import type { SupabaseClient } from "@supabase/supabase-js";
import {
  australianHolidays,
  expandMalaysiaReplacementHolidays,
  isSupportedAustralianHolidayYear,
  normalizeAustralianState,
  type WeekendMode,
} from "@hrms/domain";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  holidaySyncKey,
  planHolidaySync,
  type OfficialHoliday,
} from "@/lib/hr/holiday-sync-plan";
import {
  fetchMalaysiaHolidaysForState,
  type FetchedMalaysiaHoliday,
} from "@/lib/hr/malaysia-holidays-api";

export type HolidaySyncCounts = {
  imported: number;
  updated: number;
  skipped: number;
  error?: string;
};

function asWeekendMode(value: string | null | undefined): WeekendMode {
  if (value === "fri_sat" || value === "sun_only" || value === "sat_sun") return value;
  return "sat_sun";
}

function resolveCountry(
  organizations: { country?: string | null } | Array<{ country?: string | null }> | null | undefined,
): "MY" | "AU" {
  const row = Array.isArray(organizations) ? organizations[0] : organizations;
  return row?.country === "AU" ? "AU" : "MY";
}

/** Brings one branch and year in line with an official calendar. See planHolidaySync. */
async function applyHolidaySync(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    branchId: string;
    year: number;
    official: readonly OfficialHoliday[];
    syncKey: string;
  },
): Promise<HolidaySyncCounts> {
  const { organizationId, branchId, syncKey } = input;
  const yearStart = `${input.year}-01-01`;
  const yearEnd = `${input.year}-12-31`;
  const failed = (message: string, counts: Partial<HolidaySyncCounts> = {}) => ({
    imported: 0,
    updated: 0,
    skipped: 0,
    ...counts,
    error: message,
  });

  const [stored, exclusions] = await Promise.all([
    supabase
      .from("holidays")
      .select("id, holiday_date, name, sync_key")
      .eq("organization_id", organizationId)
      .eq("branch_id", branchId)
      .gte("holiday_date", yearStart)
      .lte("holiday_date", yearEnd),
    supabase
      .from("holiday_sync_exclusions")
      .select("holiday_date")
      .eq("organization_id", organizationId)
      .eq("branch_id", branchId)
      .gte("holiday_date", yearStart)
      .lte("holiday_date", yearEnd),
  ]);
  if (stored.error) return failed(stored.error.message);
  if (exclusions.error) return failed(exclusions.error.message);

  const plan = planHolidaySync({
    existing: (stored.data ?? []).map((row) => ({
      id: row.id as string,
      holidayDate: row.holiday_date as string,
      name: row.name as string,
      syncKey: (row.sync_key as string | null) ?? null,
    })),
    official: input.official,
    excludedDates: new Set((exclusions.data ?? []).map((row) => row.holiday_date as string)),
    syncKey,
  });
  const { skipped } = plan;

  if (plan.toInsert.length > 0) {
    const { error } = await supabase.from("holidays").insert(
      plan.toInsert.map((holiday) => ({
        organization_id: organizationId,
        branch_id: branchId,
        name: holiday.name,
        holiday_date: holiday.holidayDate,
        sync_key: syncKey,
      })),
    );
    if (error) return failed(error.message, { skipped });
  }
  const imported = plan.toInsert.length;

  // Each write skips rows HR edited since the read above, because an edit clears sync_key.
  const renames = await Promise.all(
    plan.toRename.map((holiday) =>
      supabase
        .from("holidays")
        .update({ name: holiday.name, sync_key: syncKey })
        .eq("id", holiday.id)
        .eq("organization_id", organizationId)
        .not("sync_key", "is", null),
    ),
  );
  const renameError = renames.find((result) => result.error)?.error;
  if (renameError) return failed(renameError.message, { imported, skipped });
  const updated = plan.toRename.length;

  if (plan.toTag.length > 0) {
    const { error } = await supabase
      .from("holidays")
      .update({ sync_key: syncKey })
      .in("id", plan.toTag)
      .eq("organization_id", organizationId);
    if (error) return failed(error.message, { imported, updated, skipped });
  }

  if (plan.toDelete.length > 0) {
    const { error } = await supabase
      .from("holidays")
      .delete()
      .in("id", plan.toDelete)
      .eq("organization_id", organizationId)
      .not("sync_key", "is", null);
    if (error) return failed(error.message, { imported, updated, skipped });
  }

  return { imported, updated, skipped };
}

export async function persistHolidaySync(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    branchId: string;
    year: number;
    state: string;
    fetched: FetchedMalaysiaHoliday[];
    weekendMode?: WeekendMode | string | null;
  },
): Promise<HolidaySyncCounts> {
  const weekendMode = asWeekendMode(input.weekendMode);
  return applyHolidaySync(supabase, {
    organizationId: input.organizationId,
    branchId: input.branchId,
    year: input.year,
    official: expandMalaysiaReplacementHolidays(input.fetched, weekendMode),
    syncKey: holidaySyncKey({ country: "MY", state: input.state, weekendMode }),
  });
}

/**
 * Persists bundled Australian public holidays for one branch and year.
 * Returns an error for a year that is not bundled, and zero counts for an unknown state.
 */
export async function syncBranchAustralianHolidays(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    branchId: string;
    year: number;
    state: string;
  },
): Promise<HolidaySyncCounts> {
  const auState = normalizeAustralianState(input.state);
  if (!auState) return { imported: 0, updated: 0, skipped: 0 };
  if (!isSupportedAustralianHolidayYear(input.year)) {
    return {
      imported: 0,
      updated: 0,
      skipped: 0,
      error: `Australian public holidays are not bundled for ${input.year}.`,
    };
  }

  return applyHolidaySync(supabase, {
    organizationId: input.organizationId,
    branchId: input.branchId,
    year: input.year,
    official: australianHolidays(auState, input.year),
    syncKey: holidaySyncKey({ country: "AU", state: auState }),
  });
}

/**
 * Syncs one branch across one or more years, routing by organization country (MY vs AU).
 */
export async function syncBranchHolidaysForYears(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    branchId: string;
    country: string | null | undefined;
    state: string;
    weekendMode?: WeekendMode | string | null;
    years: readonly number[];
  },
  deps: {
    fetchMalaysiaHolidays?: typeof fetchMalaysiaHolidaysForState;
  } = {},
): Promise<HolidaySyncCounts> {
  const fetchMy = deps.fetchMalaysiaHolidays ?? fetchMalaysiaHolidaysForState;
  let imported = 0;
  let updated = 0;
  let skipped = 0;

  for (const year of input.years) {
    let result: HolidaySyncCounts;
    if (input.country === "AU") {
      result = await syncBranchAustralianHolidays(supabase, {
        organizationId: input.organizationId,
        branchId: input.branchId,
        year,
        state: input.state,
      });
    } else {
      const fetched = await fetchMy(input.state, year);
      if (fetched.length === 0) continue;
      result = await persistHolidaySync(supabase, {
        organizationId: input.organizationId,
        branchId: input.branchId,
        year,
        state: input.state,
        fetched,
        weekendMode: input.weekendMode,
      });
    }

    if (result.error) {
      return { imported, updated, skipped, error: result.error };
    }
    imported += result.imported;
    updated += result.updated;
    skipped += result.skipped;
  }

  return { imported, updated, skipped };
}

export async function syncBranchesWithYears(
  years: readonly number[],
  deps: {
    admin?: SupabaseClient;
    fetchMalaysiaHolidays?: typeof fetchMalaysiaHolidaysForState;
  } = {},
): Promise<{
  branches: number;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
}> {
  const admin = deps.admin ?? createAdminClient();
  const { data: branches, error } = await admin
    .from("branches")
    // holiday_sync_exclusions also links these two tables, so the join has to name its key.
    .select("id, organization_id, state, weekend_mode, organizations!branches_organization_id_fkey(country)")
    .not("state", "is", null);

  if (error) throw new Error(error.message);

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  let counted = 0;

  for (const branch of branches ?? []) {
    const state = String(branch.state ?? "").trim();
    if (!state) continue;
    counted += 1;
    try {
      const country = resolveCountry(
        branch.organizations as { country?: string | null } | Array<{ country?: string | null }> | null,
      );
      const result = await syncBranchHolidaysForYears(
        admin,
        {
          organizationId: branch.organization_id as string,
          branchId: branch.id as string,
          country,
          state,
          weekendMode: branch.weekend_mode as string | null,
          years,
        },
        { fetchMalaysiaHolidays: deps.fetchMalaysiaHolidays },
      );
      // Years before the one that failed are already saved, so they still count.
      imported += result.imported;
      updated += result.updated;
      skipped += result.skipped;
      if (result.error) {
        console.error("State holiday sync failed", branch.id, result.error);
        failed += 1;
      }
    } catch (syncError) {
      console.error("State holiday sync failed", branch.id, syncError);
      failed += 1;
    }
  }

  return { branches: counted, imported, updated, skipped, failed };
}

export async function syncBranchesWithState(year: number): Promise<{
  branches: number;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
}> {
  return syncBranchesWithYears([year]);
}
