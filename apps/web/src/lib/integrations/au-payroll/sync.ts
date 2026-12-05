import { accountingLinesFromPayItems, type AccountingPayPush } from "@hrms/domain";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { createAdminClient } from "@/lib/supabase/admin";

import { listAuAutoSyncConnections, type AuAutoSyncConnection, type AuAccountingProvider } from "./connections";
import { accountingPushSyncUpdate } from "./outcome";
import { pushAuPayRun } from "./push";

const STATUTORY_CODE = /^(DED_|ER_)/;

export type AuAccountingSyncStatus = {
  provider: AuAccountingProvider;
  status: "pending" | "sent" | "failed";
  externalId?: string;
  lastError?: string;
};

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function dateOnly(value: unknown): string {
  return String(value ?? "").slice(0, 10);
}

export async function getAuAccountingSyncStatuses(payrunId: string): Promise<AuAccountingSyncStatus[]> {
  const organizationId = await requireOrganizationId();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("payroll_integration_syncs")
    .select("provider, status, external_journal_id, last_error")
    .eq("organization_id", organizationId)
    .eq("payrun_id", payrunId)
    .in("provider", ["xero_payroll_au", "myob_accountright"]);
  if (error) throw new Error(error.message);

  return (data ?? []).flatMap((row) => {
    if (row.provider !== "xero_payroll_au" && row.provider !== "myob_accountright") return [];
    if (row.status !== "pending" && row.status !== "sent" && row.status !== "failed") return [];
    return [{
      provider: row.provider,
      status: row.status,
      externalId: row.external_journal_id ?? undefined,
      lastError: row.last_error ?? undefined,
    }];
  });
}

async function buildPush(
  organizationId: string,
  payrunId: string,
  connection: AuAutoSyncConnection,
): Promise<AccountingPayPush> {
  const admin = createAdminClient();
  const { data: payrun, error } = await admin
    .from("payroll_payruns")
    .select("earning_period_start, earning_period_end")
    .eq("id", payrunId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!payrun) throw new Error("Pay run not found.");

  const { data: items, error: itemsError } = await admin
    .from("payroll_payrun_items")
    .select(
      "employee_id, payg_withholding, super_guarantee, payroll_item_components(amount, payroll_components(code, component_type))",
    )
    .eq("payrun_id", payrunId)
    .eq("organization_id", organizationId);
  if (itemsError) throw new Error(itemsError.message);

  const lines = accountingLinesFromPayItems(
    (items ?? []).map((item) => {
      const components = Array.isArray(item.payroll_item_components) ? item.payroll_item_components : [];
      const earnings = components.flatMap((row) => {
        const component = one(row.payroll_components) as { code?: string; component_type?: string } | null;
        const code = String(component?.code ?? "");
        const componentType = component?.component_type ? String(component.component_type) : null;
        if (!code || STATUTORY_CODE.test(code)) return [];
        if (componentType && componentType !== "earning") return [];
        const amount = Number(row.amount ?? 0);
        if (!Number.isFinite(amount) || amount === 0) return [];
        return [{ code, hours: null, rate: null, amount }];
      });
      return {
        externalEmployeeId: String(item.employee_id),
        earnings,
        paygWithholding: Number(item.payg_withholding ?? 0),
        superGuarantee: Number(item.super_guarantee ?? 0),
      };
    }),
  );

  return {
    provider: connection.provider,
    periodStart: dateOnly(payrun.earning_period_start),
    periodEnd: dateOnly(payrun.earning_period_end),
    payrollCalendarId: connection.payrollCalendarId,
    lines,
  };
}

async function pushOne(organizationId: string, payrunId: string, connection: AuAutoSyncConnection): Promise<void> {
  const admin = createAdminClient();
  const pendingAt = new Date().toISOString();
  const { error: pendingError } = await admin.from("payroll_integration_syncs").upsert(
    {
      organization_id: organizationId,
      payrun_id: payrunId,
      provider: connection.provider,
      status: "pending",
      last_error: null,
      updated_at: pendingAt,
    },
    { onConflict: "organization_id,payrun_id,provider" },
  );
  if (pendingError) throw new Error(pendingError.message);

  try {
    const push = await buildPush(organizationId, payrunId, connection);
    const result = await pushAuPayRun(push, {
      accessToken: connection.accessToken,
      tenantId: connection.tenantId,
      companyFileId: connection.companyFileId,
      apiKey: connection.apiKey,
    });
    const update = accountingPushSyncUpdate({ ok: true, externalId: result.externalId });
    const syncedAt = new Date().toISOString();
    await admin
      .from("payroll_integration_syncs")
      .update({
        status: update.status,
        external_journal_id: update.external_journal_id,
        last_error: update.last_error,
        synced_at: syncedAt,
        updated_at: syncedAt,
      })
      .eq("organization_id", organizationId)
      .eq("payrun_id", payrunId)
      .eq("provider", connection.provider);
  } catch (error) {
    const responseText = error instanceof Error ? error.message : "Accounting push failed.";
    const update = accountingPushSyncUpdate({ ok: false, responseText });
    await admin
      .from("payroll_integration_syncs")
      .update({
        status: update.status,
        external_journal_id: update.external_journal_id,
        last_error: update.last_error,
        updated_at: new Date().toISOString(),
      })
      .eq("organization_id", organizationId)
      .eq("payrun_id", payrunId)
      .eq("provider", connection.provider);
  }
}

async function pushEnabledConnections(payrunId: string): Promise<void> {
  const organizationId = await requireOrganizationId();
  const admin = createAdminClient();
  const { data: org, error } = await admin
    .from("organizations")
    .select("country")
    .eq("id", organizationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (org?.country !== "AU") return;

  const connections = await listAuAutoSyncConnections(organizationId);
  for (const connection of connections) {
    await pushOne(organizationId, payrunId, connection);
  }
}

/**
 * Pushes a locked Australian pay run to each enabled connection with auto-sync on.
 * Writes payroll_integration_syncs only. The pay run stays locked, and the hours CSV stays available.
 */
export async function maybeAutoPushAuPayRun(payrunId: string): Promise<void> {
  try {
    await pushEnabledConnections(payrunId);
  } catch {
    // Leave payroll_payruns.status as locked.
  }
}
