import { readFileSync } from "node:fs";
import path from "node:path";

import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { performYearEndCarryForward } from "@/lib/leave/rollover";
import { syncBranchesWithYears } from "@/lib/hr/sync-state-holidays";

import { createPayrollTestAdmin, payrollIntegrationEnabled } from "./helpers/payroll-db";

vi.mock("@/lib/hr/malaysia-holidays-api", () => ({
  fetchMalaysiaHolidaysForState: async () => [],
}));

const { crons } = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../apps/web/vercel.json"), "utf8"),
) as { crons: { path: string }[] };

// Mocked clients accept any query, so ambiguous joins and session lookups only fail here.
describe.skipIf(!payrollIntegrationEnabled())("cron jobs (postgres)", () => {
  const organizationId = crypto.randomUUID();
  const branchId = crypto.randomUUID();
  const employeeId = crypto.randomUUID();
  const subscriptionId = crypto.randomUUID();
  let admin: SupabaseClient;

  async function insert(table: string, row: Record<string, unknown>) {
    const { error } = await admin.from(table).insert(row);
    if (error) throw new Error(`${table}: ${error.message}`);
  }

  beforeAll(async () => {
    vi.stubEnv("CRON_SECRET", "cron-integration-secret");
    // Production has no fallback organization, and one would hide session lookups.
    vi.stubEnv("DEFAULT_ORGANIZATION_ID", undefined);
    admin = createPayrollTestAdmin();
    await insert("organizations", {
      id: organizationId,
      name: "Cron Integration Test Org",
      slug: `cron-integration-${organizationId.slice(0, 8)}`,
      country: "AU",
    });
    await insert("branches", { id: branchId, organization_id: organizationId, name: "Sydney", state: "NSW" });
    await insert("employees", {
      id: employeeId,
      organization_id: organizationId,
      branch_id: branchId,
      employee_number: "CRON-1",
      full_name: "Cron Test",
      email: `cron-${employeeId.slice(0, 8)}@example.com`,
      join_date: "2024-01-01",
      annual_leave_entitlement: 17,
    });
    await insert("leave_types", {
      organization_id: organizationId,
      name: "Annual Leave",
      entitlement_days: 12,
      carry_forward_enabled: true,
      max_carry_forward_days: 5,
    });
    await insert("report_subscriptions", {
      id: subscriptionId,
      organization_id: organizationId,
      report_slug: "headcount",
      schedule: "monthly",
      recipient_user_id: crypto.randomUUID(),
      next_run_at: "2026-01-01T00:00:00Z",
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await admin.from("organizations").delete().eq("id", organizationId);
  });

  it("syncs 2027 holidays for a branch", async () => {
    const result = await syncBranchesWithYears([2027]);
    expect(result.failed).toBe(0);

    const { data } = await admin
      .from("holidays")
      .select("holiday_date")
      .eq("branch_id", branchId)
      .eq("holiday_date", "2027-01-01");
    expect(data).toHaveLength(1);
  });

  it("rolls annual leave over to the leave type's entitlement", async () => {
    const result = await performYearEndCarryForward({ targetYear: 2027, organizationId });
    expect(result).toMatchObject({ processedCount: 1, failedCount: 0, totalCarriedDays: 5 });

    const { data } = await admin
      .from("employees")
      .select("annual_leave_entitlement, annual_leave_carry_forward")
      .eq("id", employeeId)
      .single();
    expect(data).toEqual({ annual_leave_entitlement: 12, annual_leave_carry_forward: 5 });
  });

  it.each(crons.map((cron) => cron.path))("%s succeeds without a signed-in user", async (jobPath) => {
    const routeFile = path.resolve(__dirname, `../../apps/web/src/app${jobPath}/route.ts`);
    const { GET } = await import(routeFile);
    const response: Response = await GET(
      new Request(`http://localhost${jobPath}`, {
        headers: { authorization: "Bearer cron-integration-secret" },
      }),
    );
    expect(response.status).toBe(200);
  });

  it("dispatches a due report subscription", async () => {
    const { data } = await admin
      .from("report_subscriptions")
      .select("last_run_at")
      .eq("id", subscriptionId)
      .single();
    expect(data?.last_run_at).not.toBeNull();
  });
});
