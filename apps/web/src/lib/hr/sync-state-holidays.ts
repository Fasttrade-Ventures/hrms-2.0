import type { SupabaseClient } from "@supabase/supabase-js";
import {
  australianHolidays,
  expandMalaysiaReplacementHolidays,
  holidayRowsToInsert,
  isSupportedAustralianHolidayYear,
  normalizeAustralianState,
  type WeekendMode,
} from "@hrms/domain";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  fetchMalaysiaHolidaysForState,
  planHolidayChanges,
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

export async function persistHolidaySync(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    branchId: string;
    year: number;
    fetched: FetchedMalaysiaHoliday[];
    weekendMode?: WeekendMode | string | null;
  },
): Promise<HolidaySyncCounts> {
  const { data: existing, error: existingError } = await supabase
    .from("holidays")
    .select("id, holiday_date, name")
    .eq("organization_id", input.organizationId)
    .eq("branch_id", input.branchId)
    .gte("holiday_date", `${input.year}-01-01`)
    .lte("holiday_date", `${input.year}-12-31`);

  if (existingError) {
    return { imported: 0, updated: 0, skipped: 0, error: existingError.message };
  }

  const fetched = expandMalaysiaReplacementHolidays(
    input.fetched,
    asWeekendMode(input.weekendMode),
  );

  const plan = planHolidayChanges(
    (existing ?? []).map((row) => ({
      id: row.id as string,
      holidayDate: row.holiday_date as string,
      name: row.name as string,
    })),
    fetched,
  );

  if (plan.toInsert.length > 0) {
    const { error: insertError } = await supabase.from("holidays").insert(
      plan.toInsert.map((holiday) => ({
        organization_id: input.organizationId,
        branch_id: input.branchId,
        name: holiday.name,
        holiday_date: holiday.holidayDate,
      })),
    );
    if (insertError) {
      return { imported: 0, updated: 0, skipped: plan.skipped, error: insertError.message };
    }
  }

  if (plan.toUpdate.length > 0) {
    const updateResults = await Promise.all(
      plan.toUpdate.map((holiday) =>
        supabase
          .from("holidays")
          .update({ name: holiday.name })
          .eq("id", holiday.id)
          .eq("organization_id", input.organizationId),
      ),
    );
    const updateError = updateResults.find((result) => result.error)?.error;
    if (updateError) {
      return {
        imported: plan.toInsert.length,
        updated: 0,
        skipped: plan.skipped,
        error: updateError.message,
      };
    }
  }

  return {
    imported: plan.toInsert.length,
    updated: plan.toUpdate.length,
    skipped: plan.skipped,
  };
}

/**
 * Persists bundled Australian public holidays for one branch and year.
 * Returns zero counts without error when the year or state is not supported.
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
  if (!auState || !isSupportedAustralianHolidayYear(input.year)) {
    return { imported: 0, updated: 0, skipped: 0 };
  }

  const incoming = australianHolidays(auState, input.year).map((holiday) => ({
    ...holiday,
    branchId: input.branchId,
  }));

  const { data: existingRows, error: existingError } = await supabase
    .from("holidays")
    .select("branch_id, holiday_date, name")
    .eq("organization_id", input.organizationId)
    .eq("branch_id", input.branchId)
    .gte("holiday_date", `${input.year}-01-01`)
    .lte("holiday_date", `${input.year}-12-31`);

  if (existingError) {
    return { imported: 0, updated: 0, skipped: 0, error: existingError.message };
  }

  const toInsert = holidayRowsToInsert(
    (existingRows ?? []).map((row) => ({
      branchId: row.branch_id as string | null,
      holidayDate: row.holiday_date as string,
      name: row.name as string,
    })),
    incoming,
  );
  const skipped = incoming.length - toInsert.length;

  if (toInsert.length > 0) {
    const { error: insertError } = await supabase.from("holidays").insert(
      toInsert.map((holiday) => ({
        organization_id: input.organizationId,
        branch_id: input.branchId,
        name: holiday.name,
        holiday_date: holiday.holidayDate,
      })),
    );
    if (insertError) {
      return { imported: 0, updated: 0, skipped, error: insertError.message };
    }
  }

  return { imported: toInsert.length, updated: 0, skipped };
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
    .select("id, organization_id, state, weekend_mode, organizations(country)")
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
      if (result.error) {
        failed += 1;
        continue;
      }
      imported += result.imported;
      updated += result.updated;
      skipped += result.skipped;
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
