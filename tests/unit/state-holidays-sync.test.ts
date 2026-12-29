import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { australianHolidays } from "@hrms/domain";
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
  persistHolidaySync,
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
  sync_key?: string | null;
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
  exclusions?: Array<{ organization_id: string; branch_id: string; holiday_date: string }>;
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

      if (table === "holidays" || table === "holiday_sync_exclusions") {
        const rows = (table === "holidays" ? holidays : (initial.exclusions ?? [])) as Array<
          Record<string, unknown>
        >;
        const filters: Array<(row: Record<string, unknown>) => boolean> = [];
        let mutate: ((matched: Array<Record<string, unknown>>) => void) | undefined;
        const query = {
          select: () => query,
          insert(added: Array<Record<string, unknown>>) {
            for (const row of added) rows.push({ id: `h-${seq++}`, ...row });
            return Promise.resolve({ error: null });
          },
          update(patch: Record<string, unknown>) {
            mutate = (matched) => matched.forEach((row) => Object.assign(row, patch));
            return query;
          },
          delete() {
            mutate = (matched) => matched.forEach((row) => rows.splice(rows.indexOf(row), 1));
            return query;
          },
          eq(column: string, value: unknown) {
            filters.push((row) => row[column] === value);
            return query;
          },
          in(column: string, values: unknown[]) {
            filters.push((row) => values.includes(row[column]));
            return query;
          },
          not(column: string, _op: string, _value: null) {
            filters.push((row) => row[column] != null);
            return query;
          },
          gte(column: string, value: string) {
            filters.push((row) => String(row[column]) >= value);
            return query;
          },
          lte(column: string, value: string) {
            filters.push((row) => String(row[column]) <= value);
            return query;
          },
          then(resolve: (result: { data: unknown; error: null }) => void) {
            const matched = rows.filter((row) => filters.every((filter) => filter(row)));
            mutate?.(matched);
            resolve({ data: matched.map((row) => ({ ...row })), error: null });
          },
        };
        return query;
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

  it("fails for a year that is not bundled and skips a non-Australian state", async () => {
    const { client } = createFakeSupabase({});
    expect(
      await syncBranchAustralianHolidays(client, {
        organizationId: "org-au",
        branchId: "b-1",
        year: 2028,
        state: "NSW",
      }),
    ).toMatchObject({ imported: 0, error: expect.stringContaining("2028") });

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

describe("HR edits and calendar changes", () => {
  const base = { organizationId: "org", branchId: "b", year: 2027 };
  const row = (id: string, holiday_date: string, name: string, sync_key: string | null) => ({
    id,
    organization_id: "org",
    branch_id: "b",
    holiday_date,
    name,
    sync_key,
  });
  const names = (holidays: StoredHoliday[]) =>
    Object.fromEntries(holidays.map((h) => [h.holiday_date, h.name]));
  const selangor = {
    ...base,
    state: "Selangor",
    weekendMode: "sat_sun",
    fetched: [
      { holidayDate: "2027-01-01", name: "New Year's Day" },
      { holidayDate: "2027-05-01", name: "Labour Day" },
    ],
  };

  it("keeps a renamed holiday and does not restore a deleted one", async () => {
    const { client, holidays } = createFakeSupabase({
      holidays: [row("1", "2027-01-01", "Company New Year", null)],
      exclusions: [{ organization_id: "org", branch_id: "b", holiday_date: "2027-05-01" }],
    });
    const result = await persistHolidaySync(client, selangor);
    expect(result).toEqual({ imported: 1, updated: 0, skipped: 2 });
    // 1 May 2027 is a Saturday, so its replacement Monday is a separate holiday.
    expect(holidays.map((h) => [h.holiday_date, h.name])).toEqual([
      ["2027-01-01", "Company New Year"],
      ["2027-05-03", expect.stringContaining("Replacement")],
    ]);
  });

  it("takes over imports made before sync keys and corrects names it owns", async () => {
    const { client, holidays } = createFakeSupabase({
      holidays: [
        row("1", "2027-01-01", "New Year's Day", null),
        row("2", "2027-05-01", "Labor Day", "MY:Selangor:sat_sun"),
      ],
    });
    const result = await persistHolidaySync(client, selangor);
    expect(result.updated).toBe(1);
    expect(names(holidays)["2027-05-01"]).toBe("Labour Day");
    expect(holidays.every((h) => h.sync_key === "MY:Selangor:sat_sun")).toBe(true);
  });

  it("replaces the old state's holidays and keeps HR's own", async () => {
    const { client, holidays } = createFakeSupabase({
      holidays: [row("hr", "2027-08-09", "Founder's day", null)],
    });
    await syncBranchAustralianHolidays(client, { ...base, state: "VIC" });
    expect(names(holidays)["2027-11-02"]).toBe("Melbourne Cup Day");

    await syncBranchAustralianHolidays(client, { ...base, state: "NSW" });
    const after = names(holidays);
    expect(after["2027-11-02"]).toBeUndefined();
    expect(after["2027-08-09"]).toBe("Founder's day");
    expect(Object.keys(after).sort()).toEqual(
      [...australianHolidays("NSW", 2027).map((h) => h.holidayDate), "2027-08-09"].sort(),
    );
  });

  it("drops replacement days that no longer apply when the weekend changes", async () => {
    const { client, holidays } = createFakeSupabase({});
    await persistHolidaySync(client, selangor);
    expect(names(holidays)["2027-05-03"]).toBeDefined();
    await persistHolidaySync(client, { ...selangor, weekendMode: "sun_only" });
    expect(names(holidays)["2027-05-03"]).toBeUndefined();
  });

  it("deletes nothing when the same calendar comes back short", async () => {
    const { client, holidays } = createFakeSupabase({});
    await persistHolidaySync(client, selangor);
    const before = holidays.length;
    await persistHolidaySync(client, { ...selangor, fetched: selangor.fetched.slice(0, 1) });
    expect(holidays).toHaveLength(before);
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

  it("reports an Australian branch as failed for 2028 but keeps its 2027 holidays", async () => {
    const { client, holidays } = createFakeSupabase({
      branches: [
        {
          id: "b-au",
          organization_id: "org-au",
          state: "NSW",
          weekend_mode: "sat_sun",
          organizations: { country: "AU" },
        },
      ],
    });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const summary = await syncBranchesWithYears([2027, 2028], { admin: client });

    expect(summary.failed).toBe(1);
    expect(summary.imported).toBe(australianHolidays("NSW", 2027).length);
    expect(holidays).toHaveLength(summary.imported);
    expect(logged).toHaveBeenCalledWith(
      "State holiday sync failed",
      "b-au",
      expect.stringContaining("2028"),
    );
    logged.mockRestore();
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

  it("does not report ok when a branch failed", async () => {
    mockSyncBranchesWithYears.mockResolvedValue({
      branches: 2,
      imported: 10,
      updated: 0,
      skipped: 0,
      failed: 1,
    });
    const res = await getCronStateHolidays(
      new Request("https://app.test/api/cron/state-holidays", {
        headers: { Authorization: "Bearer test-secret" },
      }),
    );
    expect(await res.json()).toMatchObject({ ok: false, failed: 1 });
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
