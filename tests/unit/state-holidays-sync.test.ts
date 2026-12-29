import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { importHolidaysSchema, loadAustralianHolidaysSchema } from "@hrms/validation";

const { mockSyncBranchesWithYears } = vi.hoisted(() => ({
  mockSyncBranchesWithYears: vi.fn(),
}));

vi.mock("@/lib/hr/sync-state-holidays", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/hr/sync-state-holidays")>();
  return {
    ...actual,
    syncBranchesWithYears: mockSyncBranchesWithYears,
  };
});

import { GET as getCronStateHolidays } from "@/app/api/cron/state-holidays/route";
import {
  syncBranchAustralianHolidays,
  syncBranchHolidaysForYears,
} from "@/lib/hr/sync-state-holidays";

const { syncBranchesWithYears } = await vi.importActual<
  typeof import("@/lib/hr/sync-state-holidays")
>("@/lib/hr/sync-state-holidays");

type StoredHoliday = {
  id: string;
  organization_id: string;
  branch_id: string | null;
  name: string;
  holiday_date: string;
};

type FakeBranch = {
  id: string;
  organization_id: string;
  state: string | null;
  weekend_mode: string | null;
  organizations: { country: string };
};

function createFakeSupabase(initial: {
  branches?: FakeBranch[];
  holidays?: StoredHoliday[];
}) {
  const holidays: StoredHoliday[] = [...(initial.holidays ?? [])];
  const branches: FakeBranch[] = [...(initial.branches ?? [])];
  let seq = 1;

  const client = {
    from(table: string) {
      if (table === "branches") {
        const filters: { notNullState?: boolean } = {};
        const builder = {
          select() {
            return builder;
          },
          not(column: string, op: string, value: unknown) {
            if (column === "state" && op === "is" && value === null) {
              filters.notNullState = true;
            }
            return Promise.resolve({
              data: filters.notNullState
                ? branches.filter((b) => b.state !== null)
                : branches,
              error: null,
            });
          },
        };
        return builder;
      }

      if (table === "holidays") {
        let eqOrg: string | undefined;
        let eqBranch: string | undefined;
        let gteDate: string | undefined;
        let lteDate: string | undefined;

        const queryBuilder = {
          select() {
            return queryBuilder;
          },
          eq(column: string, value: string) {
            if (column === "organization_id") eqOrg = value;
            if (column === "branch_id") eqBranch = value;
            return queryBuilder;
          },
          gte(_column: string, value: string) {
            gteDate = value;
            return queryBuilder;
          },
          lte(_column: string, value: string) {
            lteDate = value;
            const rows = holidays.filter(
              (row) =>
                (!eqOrg || row.organization_id === eqOrg) &&
                (!eqBranch || row.branch_id === eqBranch) &&
                (!gteDate || row.holiday_date >= gteDate) &&
                (!lteDate || row.holiday_date <= lteDate),
            );
            return Promise.resolve({ data: rows, error: null });
          },
          insert(rows: Array<Omit<StoredHoliday, "id">>) {
            for (const row of rows) {
              holidays.push({ id: `h-${seq++}`, ...row });
            }
            return Promise.resolve({ error: null });
          },
          update(patch: { name: string }) {
            let targetId: string | undefined;
            let targetOrg: string | undefined;
            const updateChain = {
              eq(column: string, value: string) {
                if (column === "id") targetId = value;
                if (column === "organization_id") targetOrg = value;
                if (targetId && targetOrg) {
                  const found = holidays.find(
                    (h) => h.id === targetId && h.organization_id === targetOrg,
                  );
                  if (found) found.name = patch.name;
                  return Promise.resolve({ error: null });
                }
                return updateChain;
              },
            };
            return updateChain;
          },
        };
        return queryBuilder;
      }

      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return { client: client as unknown as SupabaseClient, holidays };
}

describe("holiday validation schemas", () => {
  it("accepts 'all' and UUID branch IDs for upcoming year imports", () => {
    const nextYear = new Date().getFullYear() + 1;
    expect(importHolidaysSchema.safeParse({ branchId: "all", year: nextYear }).success).toBe(true);
    expect(
      loadAustralianHolidaysSchema.safeParse({
        branchId: "00000000-0000-4000-8000-000000000001",
        year: nextYear,
      }).success,
    ).toBe(true);
    expect(importHolidaysSchema.safeParse({ branchId: "bad-id", year: nextYear }).success).toBe(false);
  });
});

describe("syncBranchAustralianHolidays", () => {
  it("inserts 2027 NSW holidays and skips duplicates on second run", async () => {
    const { client, holidays } = createFakeSupabase({});
    const first = await syncBranchAustralianHolidays(client, {
      organizationId: "org-au",
      branchId: "branch-nsw",
      year: 2027,
      state: "NSW",
    });

    expect(first.error).toBeUndefined();
    expect(first.imported).toBeGreaterThan(10);
    expect(holidays.some((h) => h.holiday_date === "2027-01-01")).toBe(true);
    expect(holidays.some((h) => h.holiday_date === "2027-04-26")).toBe(true);

    const second = await syncBranchAustralianHolidays(client, {
      organizationId: "org-au",
      branchId: "branch-nsw",
      year: 2027,
      state: "NSW",
    });
    expect(second.imported).toBe(0);
    expect(second.skipped).toBe(first.imported);
  });

  it("skips gracefully for unsupported year or non-Australian state", async () => {
    const { client } = createFakeSupabase({});
    expect(
      await syncBranchAustralianHolidays(client, {
        organizationId: "org-au",
        branchId: "b-1",
        year: 2028,
        state: "NSW",
      }),
    ).toEqual({ imported: 0, updated: 0, skipped: 0 });

    expect(
      await syncBranchAustralianHolidays(client, {
        organizationId: "org-au",
        branchId: "b-1",
        year: 2027,
        state: "Selangor",
      }),
    ).toEqual({ imported: 0, updated: 0, skipped: 0 });
  });
});

describe("syncBranchHolidaysForYears and syncBranchesWithYears", () => {
  it("syncs multiple years for both MY and AU branches without failing on AU", async () => {
    const { client, holidays } = createFakeSupabase({
      branches: [
        {
          id: "b-my",
          organization_id: "org-my",
          state: "Selangor",
          weekend_mode: "sat_sun",
          organizations: { country: "MY" },
        },
        {
          id: "b-au",
          organization_id: "org-au",
          state: "VIC",
          weekend_mode: "sat_sun",
          organizations: { country: "AU" },
        },
        {
          id: "b-blank",
          organization_id: "org-my",
          state: "   ",
          weekend_mode: "sat_sun",
          organizations: { country: "MY" },
        },
        {
          id: "b-fail",
          organization_id: "org-my",
          state: "BadState",
          weekend_mode: "sat_sun",
          organizations: { country: "MY" },
        },
      ],
    });

    const fetchMalaysiaHolidays = vi.fn(async (state: string, year: number) => {
      if (state === "BadState") throw new Error("Unsupported state");
      return [{ name: "New Year's Day", holidayDate: `${year}-01-01` }];
    });

    const summary = await syncBranchesWithYears([2026, 2027], {
      admin: client,
      fetchMalaysiaHolidays,
    });

    expect(summary.branches).toBe(3);
    expect(summary.failed).toBe(1);
    expect(summary.imported).toBeGreaterThan(2);
    expect(fetchMalaysiaHolidays).toHaveBeenCalledWith("Selangor", 2026);
    expect(fetchMalaysiaHolidays).toHaveBeenCalledWith("Selangor", 2027);
    expect(fetchMalaysiaHolidays).not.toHaveBeenCalledWith("VIC", expect.anything());
    expect(holidays.some((h) => h.branch_id === "b-my" && h.holiday_date === "2027-01-01")).toBe(true);
    expect(holidays.some((h) => h.branch_id === "b-au" && h.holiday_date === "2027-01-01")).toBe(true);
    expect(holidays.some((h) => h.branch_id === "b-au" && h.holiday_date === "2027-11-02")).toBe(true);
  });

  it("aggregates counts across years in syncBranchHolidaysForYears", async () => {
    const { client } = createFakeSupabase({});
    const fetchMalaysiaHolidays = vi.fn(async (_state: string, year: number) => [
      { name: "New Year's Day", holidayDate: `${year}-01-01` },
    ]);

    const res = await syncBranchHolidaysForYears(
      client,
      {
        organizationId: "org-my",
        branchId: "b-my",
        country: "MY",
        state: "Selangor",
        weekendMode: "sat_sun",
        years: [2026, 2027],
      },
      { fetchMalaysiaHolidays },
    );

    expect(res).toEqual({ imported: 2, updated: 0, skipped: 0 });
  });
});

describe("GET /api/cron/state-holidays", () => {
  const origSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    process.env.CRON_SECRET = "test-secret";
    mockSyncBranchesWithYears.mockReset();
    mockSyncBranchesWithYears.mockResolvedValue({
      branches: 2,
      imported: 10,
      updated: 0,
      skipped: 0,
      failed: 0,
    });
  });

  it("rejects unauthorized requests", async () => {
    const res = await getCronStateHolidays(new Request("https://app.test/api/cron/state-holidays"));
    expect(res.status).toBe(401);
  });

  it("syncs current year and next year when year query param is omitted", async () => {
    const currentYear = new Date().getUTCFullYear();
    const res = await getCronStateHolidays(
      new Request("https://app.test/api/cron/state-holidays", {
        headers: { Authorization: "Bearer test-secret" },
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.years).toEqual([currentYear, currentYear + 1]);
    expect(mockSyncBranchesWithYears).toHaveBeenCalledWith([currentYear, currentYear + 1]);
  });

  it("syncs a specific year when ?year=2027 is passed and rejects invalid years", async () => {
    const res = await getCronStateHolidays(
      new Request("https://app.test/api/cron/state-holidays?year=2027", {
        headers: { Authorization: "Bearer test-secret" },
      }),
    );
    expect(res.status).toBe(200);
    expect(mockSyncBranchesWithYears).toHaveBeenCalledWith([2027]);

    const bad = await getCronStateHolidays(
      new Request("https://app.test/api/cron/state-holidays?year=abc", {
        headers: { Authorization: "Bearer test-secret" },
      }),
    );
    expect(bad.status).toBe(400);
    process.env.CRON_SECRET = origSecret;
  });
});
