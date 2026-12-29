"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createBranchSchema,
  createDepartmentSchema,
  createPositionSchema,
  createHolidaySchema,
  createLeaveTypeSchema,
  createShiftSchema,
  createClaimTypeSchema,
  updateClaimTypeSchema,
  createAssetCategorySchema,
  updateAssetCategorySchema,
  importHolidaysSchema,
  loadAustralianHolidaysSchema,
  createRosterEntrySchema,
  updateBranchSchema,
  updateDepartmentSchema,
  updatePositionSchema,
  updateHolidaySchema,
  updateLeaveTypeSchema,
  updateShiftSchema,
} from "@hrms/validation";
import {
  SET_BRANCH_STATE_FIRST,
  SUPPORTED_AU_HOLIDAY_YEARS,
  isSupportedAustralianHolidayYear,
  normalizeAustralianState,
} from "@hrms/domain";

import { requireRole } from "@/lib/auth/session";
import { fetchMalaysiaHolidaysForState } from "@/lib/hr/malaysia-holidays-api";
import {
  persistHolidaySync,
  syncBranchAustralianHolidays,
  syncBranchHolidaysForYears,
} from "@/lib/hr/sync-state-holidays";
import { getOrganizationId } from "@/lib/hr/organization";
import { loadOrganizationCountry } from "@/lib/payroll/organization-country";
import { createClient } from "@/lib/supabase/server";
import { createAssetCategory, updateAssetCategory } from "@/lib/assets/categories";

export type OrgActionState = {
  error?: string;
  success?: string;
};

export type ImportHolidaysResult = {
  imported: number;
  updated: number;
  skipped: number;
  error?: string;
  success?: string;
};

function readOptionalUuid(formData: FormData, name: string): string | null {
  const value = String(formData.get(name) ?? "").trim();
  return value ? value : null;
}

function readCheckbox(formData: FormData, name: string): boolean {
  return formData.get(name) === "on" || formData.get(name) === "true";
}

function normalizeTime(value: string): string {
  const trimmed = value.trim();
  return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
}

function readBranchForm(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    address: String(formData.get("address") ?? "").trim(),
    state: String(formData.get("state") ?? "").trim(),
    weekendMode: String(formData.get("weekendMode") ?? "sat_sun").trim(),
    payrollCutoffDay: String(formData.get("payrollCutoffDay") ?? "6").trim(),
    hrdfEnabled: readCheckbox(formData, "hrdfEnabled"),
    hrdfRegistrationNumber: String(formData.get("hrdfRegistrationNumber") ?? "").trim(),
    hrdfRatePercent: String(formData.get("hrdfRatePercent") ?? "1").trim(),
    lindungEnabled: readCheckbox(formData, "lindungEnabled"),
    epfEmployerNumber: String(formData.get("epfEmployerNumber") ?? "").trim(),
    socsoEmployerCode: String(formData.get("socsoEmployerCode") ?? "").trim(),
    lhdnEmployerNumber: String(formData.get("lhdnEmployerNumber") ?? "").trim(),
    epfWageRounding: String(formData.get("epfWageRounding") ?? "none").trim(),
    lindungEmployerRatePercent: String(formData.get("lindungEmployerRatePercent") ?? "").trim() || undefined,
    geofenceEnabled: readCheckbox(formData, "geofenceEnabled"),
    latitude: String(formData.get("latitude") ?? "").trim() || undefined,
    longitude: String(formData.get("longitude") ?? "").trim() || undefined,
    geofenceRadiusM: String(formData.get("geofenceRadiusM") ?? "100").trim(),
    geofenceOutsideAction: String(formData.get("geofenceOutsideAction") ?? "flag").trim(),
  };
}

function branchPayload(parsed: {
  name: string;
  address: string | null;
  state: string | null;
  weekendMode: string;
  payrollCutoffDay: number;
  hrdfEnabled: boolean;
  hrdfRegistrationNumber: string | null;
  hrdfRatePercent: number;
  lindungEnabled: boolean;
  epfEmployerNumber: string | null;
  socsoEmployerCode: string | null;
  lhdnEmployerNumber: string | null;
  epfWageRounding: string;
  lindungEmployerRatePercent?: number;
  geofenceEnabled: boolean;
  latitude: number | null;
  longitude: number | null;
  geofenceRadiusM: number;
  geofenceOutsideAction: "flag" | "block";
}) {
  return {
    name: parsed.name,
    address: parsed.address,
    state: parsed.state,
    weekend_mode: parsed.weekendMode,
    payroll_cutoff_day: parsed.payrollCutoffDay,
    hrdf_enabled: parsed.hrdfEnabled,
    hrdf_registration_number: parsed.hrdfRegistrationNumber,
    hrdf_rate: parsed.hrdfRatePercent / 100,
    lindung_enabled: parsed.lindungEnabled,
    epf_employer_number: parsed.epfEmployerNumber,
    socso_employer_code: parsed.socsoEmployerCode,
    lhdn_employer_number: parsed.lhdnEmployerNumber,
    epf_wage_rounding: parsed.epfWageRounding,
    lindung_employer_rate:
      parsed.lindungEmployerRatePercent != null ? parsed.lindungEmployerRatePercent / 100 : 0,
    geofence_enabled: parsed.geofenceEnabled,
    latitude: parsed.latitude,
    longitude: parsed.longitude,
    geofence_radius_m: parsed.geofenceRadiusM,
    geofence_outside_action: parsed.geofenceOutsideAction,
  };
}

function revalidateOrg(paths: string[] = []) {
  revalidatePath("/hr/organization");
  for (const path of paths) {
    revalidatePath(path);
  }
}

function revalidateHolidayPaths(extraPaths: string[] = []) {
  revalidateOrg([
    "/hr/organization/holidays",
    "/hr/calendar",
    "/employee/calendar",
    "/manager/team-calendar",
    "/branch-admin/calendar",
    "/employee/leave",
    ...extraPaths,
  ]);
}

/**
 * Best-effort sync of current + next calendar year holidays when a branch's state is set or changed.
 * Never throws so an upstream holiday API outage does not block branch creation or edits.
 * Returns false when it failed. The scheduled sync then finishes the job.
 */
async function syncBranchCurrentAndNextYear(input: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  organizationId: string;
  branchId: string;
  country: "MY" | "AU";
  state: string | null;
  weekendMode: string;
}): Promise<boolean> {
  const state = input.state?.trim();
  if (!state) return true;
  const currentYear = new Date().getUTCFullYear();
  // Next year's Australian list may not be bundled yet. That is not a problem with this branch.
  const skipNextYear =
    input.country === "AU" && !isSupportedAustralianHolidayYear(currentYear + 1);
  try {
    const result = await syncBranchHolidaysForYears(input.supabase, {
      organizationId: input.organizationId,
      branchId: input.branchId,
      country: input.country,
      state,
      weekendMode: input.weekendMode,
      years: skipNextYear ? [currentYear] : [currentYear, currentYear + 1],
    });
    if (!result.error) return true;
    console.error("Branch holiday auto-sync failed", input.branchId, result.error);
  } catch (error) {
    console.error("Branch holiday auto-sync failed", input.branchId, error);
  }
  return false;
}

export async function createBranch(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const supabase = await createClient();
  const country = await loadOrganizationCountry(supabase, organizationId);
  const parsed = createBranchSchema.safeParse({ ...readBranchForm(formData), country });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid branch details." };
  }

  const { data: createdBranch, error } = await supabase
    .from("branches")
    .insert({
      organization_id: organizationId,
      ...branchPayload(parsed.data),
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  if (createdBranch?.id && parsed.data.state) {
    await syncBranchCurrentAndNextYear({
      supabase,
      organizationId,
      branchId: createdBranch.id,
      country,
      state: parsed.data.state,
      weekendMode: parsed.data.weekendMode,
    });
    revalidateHolidayPaths(["/hr/organization/branches"]);
  } else {
    revalidateOrg(["/hr/organization/branches"]);
  }

  redirect("/hr/organization/branches");
}

export async function updateBranch(
  branchId: string,
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const supabase = await createClient();
  const country = await loadOrganizationCountry(supabase, organizationId);
  const parsed = updateBranchSchema.safeParse({ ...readBranchForm(formData), country });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid branch details." };
  }

  const { data: previousBranch } = await supabase
    .from("branches")
    .select("state, weekend_mode")
    .eq("id", branchId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  const { error } = await supabase
    .from("branches")
    .update(branchPayload(parsed.data))
    .eq("id", branchId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  const stateOrWeekendChanged =
    (previousBranch?.state ?? null) !== (parsed.data.state ?? null) ||
    (previousBranch?.weekend_mode ?? "sat_sun") !== parsed.data.weekendMode;

  let holidaysSynced = true;
  if (parsed.data.state && stateOrWeekendChanged) {
    holidaysSynced = await syncBranchCurrentAndNextYear({
      supabase,
      organizationId,
      branchId,
      country,
      state: parsed.data.state,
      weekendMode: parsed.data.weekendMode,
    });
    revalidateHolidayPaths([
      "/hr/organization/branches",
      `/hr/organization/branches/${branchId}/edit`,
    ]);
  } else {
    revalidateOrg(["/hr/organization/branches", `/hr/organization/branches/${branchId}/edit`]);
  }

  return {
    success: holidaysSynced
      ? "Branch saved."
      : "Branch saved, but its public holidays could not be updated. Import them from the Holidays page.",
  };
}

export async function deleteBranch(branchId: string): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();
  const supabase = await createClient();

  const { count, error: countError } = await supabase
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("branch_id", branchId);

  if (countError) return { error: countError.message };
  if ((count ?? 0) > 0) {
    return { error: "Cannot delete a branch that still has employees assigned." };
  }

  const { error } = await supabase
    .from("branches")
    .delete()
    .eq("id", branchId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/branches"]);
  return { success: "Branch deleted." };
}

export async function createDepartment(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = createDepartmentSchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    branchId: readOptionalUuid(formData, "branchId"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid department details." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("departments").insert({
    organization_id: organizationId,
    name: parsed.data.name,
    branch_id: parsed.data.branchId ?? null,
  });

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/departments"]);
  redirect("/hr/organization/departments");
}

export async function updateDepartment(
  departmentId: string,
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = updateDepartmentSchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    branchId: readOptionalUuid(formData, "branchId"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid department details." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("departments")
    .update({
      name: parsed.data.name,
      branch_id: parsed.data.branchId ?? null,
    })
    .eq("id", departmentId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateOrg([
    "/hr/organization/departments",
    `/hr/organization/departments/${departmentId}/edit`,
  ]);
  return { success: "Department saved." };
}

export async function deleteDepartment(departmentId: string): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();
  const supabase = await createClient();

  const { count, error: countError } = await supabase
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("department_id", departmentId);

  if (countError) return { error: countError.message };
  if ((count ?? 0) > 0) {
    return { error: "Cannot delete a department that still has employees assigned." };
  }

  const { error } = await supabase
    .from("departments")
    .delete()
    .eq("id", departmentId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/departments"]);
  return { success: "Department deleted." };
}

export async function createPosition(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = createPositionSchema.safeParse({
    title: String(formData.get("title") ?? "").trim(),
    departmentId: readOptionalUuid(formData, "departmentId"),
    description: String(formData.get("description") ?? "").trim() || null,
    isActive: formData.has("isActive") ? formData.get("isActive") === "true" || formData.get("isActive") === "on" : true,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid position details." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("positions").insert({
    organization_id: organizationId,
    title: parsed.data.title,
    department_id: parsed.data.departmentId ?? null,
    description: parsed.data.description ?? null,
    is_active: parsed.data.isActive,
  });

  if (error) {
    if (error.message.includes("duplicate") || error.message.includes("unique")) {
      return { error: "A position with this title already exists in your organization." };
    }
    return { error: error.message };
  }

  revalidateOrg(["/hr/organization/positions"]);
  return { success: `Position "${parsed.data.title}" created successfully.` };
}

export async function updatePosition(
  positionId: string,
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = updatePositionSchema.safeParse({
    title: String(formData.get("title") ?? "").trim(),
    departmentId: readOptionalUuid(formData, "departmentId"),
    description: String(formData.get("description") ?? "").trim() || null,
    isActive: formData.get("isActive") === "true" || formData.get("isActive") === "on",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid position details." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("positions")
    .update({
      title: parsed.data.title,
      department_id: parsed.data.departmentId ?? null,
      description: parsed.data.description ?? null,
      is_active: parsed.data.isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("id", positionId)
    .eq("organization_id", organizationId);

  if (error) {
    if (error.message.includes("duplicate") || error.message.includes("unique")) {
      return { error: "A position with this title already exists in your organization." };
    }
    return { error: error.message };
  }

  revalidateOrg([
    "/hr/organization/positions",
    `/hr/organization/positions/${positionId}/edit`,
  ]);
  return { success: "Position saved." };
}

export async function deletePosition(positionId: string): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();
  const supabase = await createClient();

  const { count, error: countError } = await supabase
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("position_id", positionId);

  if (countError) return { error: countError.message };
  if ((count ?? 0) > 0) {
    return { error: "Cannot delete a position that still has employees assigned." };
  }

  const { error } = await supabase
    .from("positions")
    .delete()
    .eq("id", positionId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/positions"]);
  return { success: "Position deleted." };
}

export async function createShift(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = createShiftSchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    startTime: String(formData.get("startTime") ?? "").trim(),
    endTime: String(formData.get("endTime") ?? "").trim(),
    graceMinutes: String(formData.get("graceMinutes") ?? "0").trim(),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid shift details." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("shifts").insert({
    organization_id: organizationId,
    name: parsed.data.name,
    start_time: normalizeTime(parsed.data.startTime),
    end_time: normalizeTime(parsed.data.endTime),
    grace_minutes: parsed.data.graceMinutes,
  });

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/shifts"]);
  redirect("/hr/organization/shifts");
}

export async function updateShift(
  shiftId: string,
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = updateShiftSchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    startTime: String(formData.get("startTime") ?? "").trim(),
    endTime: String(formData.get("endTime") ?? "").trim(),
    graceMinutes: String(formData.get("graceMinutes") ?? "0").trim(),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid shift details." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("shifts")
    .update({
      name: parsed.data.name,
      start_time: normalizeTime(parsed.data.startTime),
      end_time: normalizeTime(parsed.data.endTime),
      grace_minutes: parsed.data.graceMinutes,
    })
    .eq("id", shiftId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/shifts", `/hr/organization/shifts/${shiftId}/edit`]);
  return { success: "Shift saved." };
}

export async function deleteShift(shiftId: string): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();
  const supabase = await createClient();

  const { count, error: countError } = await supabase
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("shift_id", shiftId);

  if (countError) return { error: countError.message };
  if ((count ?? 0) > 0) {
    return { error: "Cannot delete a shift that still has employees assigned." };
  }

  const { error } = await supabase
    .from("shifts")
    .delete()
    .eq("id", shiftId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/shifts"]);
  return { success: "Shift deleted." };
}

export async function createHoliday(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = createHolidaySchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    holidayDate: String(formData.get("holidayDate") ?? "").trim(),
    branchId: readOptionalUuid(formData, "branchId"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid holiday details." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("holidays").insert({
    organization_id: organizationId,
    name: parsed.data.name,
    holiday_date: parsed.data.holidayDate,
    branch_id: parsed.data.branchId ?? null,
  });

  if (error) return { error: error.message };

  revalidateHolidayPaths();
  redirect("/hr/organization/holidays");
}

/** Stops the holiday sync from adding back a branch date that HR removed or moved. */
async function excludeHolidayDateFromSync(
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: { organizationId: string; branchId: string; holidayDate: string },
): Promise<string | null> {
  const { error } = await supabase.from("holiday_sync_exclusions").upsert(
    {
      organization_id: input.organizationId,
      branch_id: input.branchId,
      holiday_date: input.holidayDate,
    },
    { onConflict: "organization_id,branch_id,holiday_date", ignoreDuplicates: true },
  );
  return error?.message ?? null;
}

export async function updateHoliday(
  holidayId: string,
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = updateHolidaySchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    holidayDate: String(formData.get("holidayDate") ?? "").trim(),
    branchId: readOptionalUuid(formData, "branchId"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid holiday details." };
  }

  const supabase = await createClient();
  const { data: previous, error: previousError } = await supabase
    .from("holidays")
    .select("branch_id, holiday_date")
    .eq("id", holidayId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (previousError) return { error: previousError.message };
  if (!previous) return { error: "Holiday not found." };

  const branchId = parsed.data.branchId ?? null;
  const { error } = await supabase
    .from("holidays")
    .update({
      name: parsed.data.name,
      holiday_date: parsed.data.holidayDate,
      branch_id: branchId,
      // The row is HR's now, so the holiday sync leaves it alone.
      sync_key: null,
    })
    .eq("id", holidayId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  const moved =
    previous.holiday_date !== parsed.data.holidayDate || previous.branch_id !== branchId;
  if (previous.branch_id && moved) {
    const exclusionError = await excludeHolidayDateFromSync(supabase, {
      organizationId,
      branchId: previous.branch_id,
      holidayDate: previous.holiday_date,
    });
    if (exclusionError) return { error: exclusionError };
  }

  revalidateHolidayPaths([`/hr/organization/holidays/${holidayId}/edit`]);
  return { success: "Holiday saved." };
}

export async function deleteHoliday(holidayId: string): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();
  const supabase = await createClient();

  const { data: holiday, error: holidayError } = await supabase
    .from("holidays")
    .select("branch_id, holiday_date")
    .eq("id", holidayId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (holidayError) return { error: holidayError.message };
  if (holiday?.branch_id) {
    const exclusionError = await excludeHolidayDateFromSync(supabase, {
      organizationId,
      branchId: holiday.branch_id,
      holidayDate: holiday.holiday_date,
    });
    if (exclusionError) return { error: exclusionError };
  }

  const { error } = await supabase
    .from("holidays")
    .delete()
    .eq("id", holidayId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateHolidayPaths();
  return { success: "Holiday deleted." };
}

function formatImportSummary(counts: {
  imported: number;
  updated: number;
  skipped: number;
  branchesWithoutState?: number;
  emptyMessage: string;
}): string {
  if (counts.imported === 0 && counts.updated === 0) {
    return counts.emptyMessage;
  }

  const parts: string[] = [];
  if (counts.imported > 0) {
    parts.push(`imported ${counts.imported} new holiday${counts.imported === 1 ? "" : "s"}`);
  }
  if (counts.updated > 0) {
    parts.push(`updated ${counts.updated} holiday name${counts.updated === 1 ? "" : "s"}`);
  }
  if (counts.skipped > 0) {
    parts.push(`${counts.skipped} unchanged`);
  }
  if ((counts.branchesWithoutState ?? 0) > 0) {
    const missing = counts.branchesWithoutState!;
    parts.push(`${missing} branch${missing === 1 ? "" : "es"} skipped without state`);
  }

  return `${parts[0]![0]!.toUpperCase()}${parts[0]!.slice(1)}${parts.length > 1 ? `; ${parts.slice(1).join("; ")}` : ""}.`;
}

export async function importHolidays(input: {
  branchId: string;
  year: number;
}): Promise<ImportHolidaysResult> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = importHolidaysSchema.safeParse(input);
  if (!parsed.success) {
    return {
      imported: 0,
      updated: 0,
      skipped: 0,
      error: parsed.error.issues[0]?.message ?? "Invalid import request.",
    };
  }

  const supabase = await createClient();
  if ((await loadOrganizationCountry(supabase, organizationId)) === "AU") {
    return {
      imported: 0,
      updated: 0,
      skipped: 0,
      error: "Malaysian public holidays cannot be imported for an Australian company.",
    };
  }

  if (parsed.data.branchId === "all") {
    const { data: branches, error: branchesError } = await supabase
      .from("branches")
      .select("id, name, state, weekend_mode")
      .eq("organization_id", organizationId)
      .order("name");

    if (branchesError) {
      return { imported: 0, updated: 0, skipped: 0, error: branchesError.message };
    }

    const withState = (branches ?? []).filter((branch) => Boolean(branch.state?.trim()));
    const withoutState = (branches ?? []).length - withState.length;

    if (withState.length === 0) {
      return {
        imported: 0,
        updated: 0,
        skipped: 0,
        error: "Set a state on at least one branch before importing public holidays.",
      };
    }

    let imported = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    let lastError: string | undefined;

    for (const branch of withState) {
      try {
        const fetched = await fetchMalaysiaHolidaysForState(branch.state!, parsed.data.year);
        if (fetched.length === 0) continue;
        const result = await persistHolidaySync(supabase, {
          organizationId,
          branchId: branch.id,
          year: parsed.data.year,
          state: branch.state!,
          fetched,
          weekendMode: branch.weekend_mode,
        });
        if (result.error) {
          failed += 1;
          lastError = result.error;
          continue;
        }
        imported += result.imported;
        updated += result.updated;
        skipped += result.skipped;
      } catch (error) {
        failed += 1;
        lastError = error instanceof Error ? error.message : "Could not fetch holidays.";
      }
    }

    if (failed === withState.length) {
      return {
        imported,
        updated,
        skipped,
        error: lastError ?? "Could not import public holidays for any branch.",
      };
    }

    revalidateHolidayPaths();

    if (failed > 0) {
      return {
        imported,
        updated,
        skipped,
        error: `${failed} branch${failed === 1 ? "" : "es"} failed to sync (${lastError ?? "unknown error"}). Imported ${imported}, updated ${updated}, ${skipped} unchanged.`,
      };
    }

    return {
      imported,
      updated,
      skipped,
      success: formatImportSummary({
        imported,
        updated,
        skipped,
        branchesWithoutState: withoutState,
        emptyMessage: `Public holidays for ${parsed.data.year} are already imported across ${withState.length} branch${withState.length === 1 ? "" : "es"}.`,
      }),
    };
  }

  const { data: branch, error: branchError } = await supabase
    .from("branches")
    .select("id, name, state, weekend_mode")
    .eq("organization_id", organizationId)
    .eq("id", parsed.data.branchId)
    .maybeSingle();

  if (branchError) {
    return { imported: 0, updated: 0, skipped: 0, error: branchError.message };
  }
  if (!branch) {
    return { imported: 0, updated: 0, skipped: 0, error: "Branch not found." };
  }
  if (!branch.state?.trim()) {
    return {
      imported: 0,
      updated: 0,
      skipped: 0,
      error: "Set the branch state before importing public holidays.",
    };
  }

  let fetched;
  try {
    fetched = await fetchMalaysiaHolidaysForState(branch.state, parsed.data.year);
  } catch (error) {
    return {
      imported: 0,
      updated: 0,
      skipped: 0,
      error: error instanceof Error ? error.message : "Could not fetch holidays.",
    };
  }

  if (fetched.length === 0) {
    return {
      imported: 0,
      updated: 0,
      skipped: 0,
      error: "No confirmed public holidays found for this state and year.",
    };
  }

  const result = await persistHolidaySync(supabase, {
    organizationId,
    branchId: parsed.data.branchId,
    year: parsed.data.year,
    state: branch.state,
    fetched,
    weekendMode: branch.weekend_mode,
  });

  if (result.error) {
    return { imported: result.imported, updated: result.updated, skipped: result.skipped, error: result.error };
  }

  revalidateHolidayPaths();

  return {
    imported: result.imported,
    updated: result.updated,
    skipped: result.skipped,
    success: formatImportSummary({
      imported: result.imported,
      updated: result.updated,
      skipped: result.skipped,
      emptyMessage: "Public holidays for this branch and year are already imported.",
    }),
  };
}

/**
 * Loads bundled national plus state or territory public holidays for one or all branches.
 * Australian companies only. Safe to run twice: rows already stored are skipped.
 */
export async function loadAustralianHolidays(input: {
  branchId: string;
  year: number;
}): Promise<ImportHolidaysResult> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();
  const failed = (error: string): ImportHolidaysResult => ({
    imported: 0,
    updated: 0,
    skipped: 0,
    error,
  });

  const parsed = loadAustralianHolidaysSchema.safeParse(input);
  if (!parsed.success) {
    return failed(parsed.error.issues[0]?.message ?? "Select a branch and valid year.");
  }

  const { branchId, year } = parsed.data;
  if (!isSupportedAustralianHolidayYear(year)) {
    return failed(
      `Australian holidays are only bundled for ${SUPPORTED_AU_HOLIDAY_YEARS.join(", ")}.`,
    );
  }

  const supabase = await createClient();
  const country = await loadOrganizationCountry(supabase, organizationId);
  if (country !== "AU") {
    return failed("Australian holidays can only be loaded for an Australian company.");
  }

  if (branchId === "all") {
    const { data: branches, error: branchesError } = await supabase
      .from("branches")
      .select("id, state")
      .eq("organization_id", organizationId)
      .order("name");

    if (branchesError) return failed(branchesError.message);

    const validBranches = (branches ?? []).filter((row) =>
      Boolean(normalizeAustralianState(row.state)),
    );
    const missingStateCount = (branches ?? []).length - validBranches.length;

    if (validBranches.length === 0) {
      return failed(SET_BRANCH_STATE_FIRST);
    }

    let imported = 0;
    let updated = 0;
    let skipped = 0;

    for (const branch of validBranches) {
      const result = await syncBranchAustralianHolidays(supabase, {
        organizationId,
        branchId: branch.id,
        year,
        state: branch.state!,
      });
      if (result.error) {
        return { imported, updated, skipped, error: result.error };
      }
      imported += result.imported;
      updated += result.updated;
      skipped += result.skipped;
    }

    revalidateHolidayPaths();

    if (imported === 0 && updated === 0) {
      return {
        imported: 0,
        updated: 0,
        skipped,
        success: `${year} holidays are already loaded across ${validBranches.length} branch${validBranches.length === 1 ? "" : "es"}.`,
      };
    }

    return {
      imported,
      updated,
      skipped,
      success: formatImportSummary({
        imported,
        updated,
        skipped,
        branchesWithoutState: missingStateCount,
        emptyMessage: `${year} holidays are already loaded.`,
      }),
    };
  }

  const { data: branch, error: branchError } = await supabase
    .from("branches")
    .select("id, state")
    .eq("organization_id", organizationId)
    .eq("id", branchId)
    .maybeSingle();

  if (branchError) return failed(branchError.message);
  if (!branch) return failed("Branch not found.");

  const state = normalizeAustralianState(branch.state);
  if (!state) return failed(SET_BRANCH_STATE_FIRST);

  const result = await syncBranchAustralianHolidays(supabase, {
    organizationId,
    branchId,
    year,
    state,
  });

  if (result.error) {
    return { imported: 0, updated: 0, skipped: result.skipped, error: result.error };
  }

  revalidateHolidayPaths();

  if (result.imported === 0 && result.updated === 0) {
    return {
      imported: 0,
      updated: 0,
      skipped: result.skipped,
      success: `${year} holidays for ${state} are already loaded for this branch.`,
    };
  }

  return {
    imported: result.imported,
    updated: result.updated,
    skipped: result.skipped,
    success: formatImportSummary({
      imported: result.imported,
      updated: result.updated,
      skipped: result.skipped,
      emptyMessage: `${year} holidays for ${state} are already loaded for this branch.`,
    }),
  };
}

/** Backwards-compatible wrapper for callers targeting 2026 only. */
export async function loadAustralianHolidays2026(input: {
  branchId: string;
}): Promise<ImportHolidaysResult> {
  return loadAustralianHolidays({ branchId: input.branchId, year: 2026 });
}

export async function createLeaveType(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = createLeaveTypeSchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    entitlementDays: String(formData.get("entitlementDays") ?? "0").trim(),
    requiresAttachment: readCheckbox(formData, "requiresAttachment"),
    isUnpaid: readCheckbox(formData, "isUnpaid"),
    accrualFrequency: String(formData.get("accrualFrequency") ?? "none").trim(),
    monthlyAccrualRate: String(formData.get("monthlyAccrualRate") ?? "0").trim(),
    carryForwardEnabled: readCheckbox(formData, "carryForwardEnabled"),
    maxCarryForwardDays: String(formData.get("maxCarryForwardDays") ?? "0").trim(),
    carryForwardExpiryMonths: formData.get("carryForwardExpiryMonths") ? String(formData.get("carryForwardExpiryMonths")).trim() : null,
    carryForwardExpiryCutoffDate: String(formData.get("carryForwardExpiryCutoffDate") ?? "").trim() || null,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid leave type details." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("leave_types").insert({
    organization_id: organizationId,
    name: parsed.data.name,
    entitlement_days: parsed.data.entitlementDays,
    requires_attachment: parsed.data.requiresAttachment,
    is_unpaid: parsed.data.isUnpaid,
    accrual_frequency: parsed.data.accrualFrequency,
    monthly_accrual_rate: parsed.data.monthlyAccrualRate,
    carry_forward_enabled: parsed.data.carryForwardEnabled,
    max_carry_forward_days: parsed.data.maxCarryForwardDays,
    carry_forward_expiry_months: parsed.data.carryForwardExpiryMonths,
    carry_forward_expiry_cutoff_date: parsed.data.carryForwardExpiryCutoffDate,
  });

  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.code === "23505") {
      return { error: "A leave type with this name already exists." };
    }
    return { error: error.message };
  }

  revalidateOrg(["/hr/organization/leave-types"]);
  redirect("/hr/organization/leave-types");
}

export async function updateLeaveType(
  leaveTypeId: string,
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = updateLeaveTypeSchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    entitlementDays: String(formData.get("entitlementDays") ?? "0").trim(),
    requiresAttachment: readCheckbox(formData, "requiresAttachment"),
    isUnpaid: readCheckbox(formData, "isUnpaid"),
    accrualFrequency: String(formData.get("accrualFrequency") ?? "none").trim(),
    monthlyAccrualRate: String(formData.get("monthlyAccrualRate") ?? "0").trim(),
    carryForwardEnabled: readCheckbox(formData, "carryForwardEnabled"),
    maxCarryForwardDays: String(formData.get("maxCarryForwardDays") ?? "0").trim(),
    carryForwardExpiryMonths: formData.get("carryForwardExpiryMonths") ? String(formData.get("carryForwardExpiryMonths")).trim() : null,
    carryForwardExpiryCutoffDate: String(formData.get("carryForwardExpiryCutoffDate") ?? "").trim() || null,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid leave type details." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("leave_types")
    .update({
      name: parsed.data.name,
      entitlement_days: parsed.data.entitlementDays,
      requires_attachment: parsed.data.requiresAttachment,
      is_unpaid: parsed.data.isUnpaid,
      accrual_frequency: parsed.data.accrualFrequency,
      monthly_accrual_rate: parsed.data.monthlyAccrualRate,
      carry_forward_enabled: parsed.data.carryForwardEnabled,
      max_carry_forward_days: parsed.data.maxCarryForwardDays,
      carry_forward_expiry_months: parsed.data.carryForwardExpiryMonths,
      carry_forward_expiry_cutoff_date: parsed.data.carryForwardExpiryCutoffDate,
    })
    .eq("id", leaveTypeId)
    .eq("organization_id", organizationId);

  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.code === "23505") {
      return { error: "A leave type with this name already exists." };
    }
    return { error: error.message };
  }

  revalidateOrg([
    "/hr/organization/leave-types",
    `/hr/organization/leave-types/${leaveTypeId}/edit`,
  ]);
  return { success: "Leave type saved." };
}

export async function deleteLeaveType(leaveTypeId: string): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();
  const supabase = await createClient();

  const { count, error: countError } = await supabase
    .from("leave_requests")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("leave_type_id", leaveTypeId);

  if (countError) return { error: countError.message };
  if ((count ?? 0) > 0) {
    return { error: "Cannot delete a leave type that has leave requests." };
  }

  const { error } = await supabase
    .from("leave_types")
    .delete()
    .eq("id", leaveTypeId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/leave-types"]);
  return { success: "Leave type deleted." };
}

export async function createClaimType(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const isMileage = readCheckbox(formData, "isMileage");
  const requiresReceipt = readCheckbox(formData, "requiresReceipt");
  const maxAmountRaw = String(formData.get("maxAmount") ?? "").trim();
  const ratePerKmRaw = String(formData.get("ratePerKm") ?? "").trim();

  const parsed = createClaimTypeSchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    maxAmount: maxAmountRaw ? maxAmountRaw : null,
    payrollTreatment: String(formData.get("payrollTreatment") ?? "reimbursement").trim(),
    isMileage,
    ratePerKm: isMileage && ratePerKmRaw ? ratePerKmRaw : null,
    requiresReceipt,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid claim type details." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("claim_types").insert({
    organization_id: organizationId,
    name: parsed.data.name,
    max_amount: parsed.data.maxAmount,
    payroll_treatment: parsed.data.payrollTreatment,
    is_mileage: parsed.data.isMileage,
    rate_per_km: parsed.data.ratePerKm,
    requires_receipt: parsed.data.requiresReceipt,
  });

  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.code === "23505") {
      return { error: "A claim type with this name already exists." };
    }
    return { error: error.message };
  }

  revalidateOrg(["/hr/organization/claim-types"]);
  redirect("/hr/organization/claim-types");
}

export async function updateClaimType(
  claimTypeId: string,
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const isMileage = readCheckbox(formData, "isMileage");
  const requiresReceipt = readCheckbox(formData, "requiresReceipt");
  const maxAmountRaw = String(formData.get("maxAmount") ?? "").trim();
  const ratePerKmRaw = String(formData.get("ratePerKm") ?? "").trim();

  const parsed = updateClaimTypeSchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    maxAmount: maxAmountRaw ? maxAmountRaw : null,
    payrollTreatment: String(formData.get("payrollTreatment") ?? "reimbursement").trim(),
    isMileage,
    ratePerKm: isMileage && ratePerKmRaw ? ratePerKmRaw : null,
    requiresReceipt,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid claim type details." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("claim_types")
    .update({
      name: parsed.data.name,
      max_amount: parsed.data.maxAmount,
      payroll_treatment: parsed.data.payrollTreatment,
      is_mileage: parsed.data.isMileage,
      rate_per_km: parsed.data.ratePerKm,
      requires_receipt: parsed.data.requiresReceipt,
    })
    .eq("id", claimTypeId)
    .eq("organization_id", organizationId);

  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.code === "23505") {
      return { error: "A claim type with this name already exists." };
    }
    return { error: error.message };
  }

  revalidateOrg([
    "/hr/organization/claim-types",
    `/hr/organization/claim-types/${claimTypeId}/edit`,
  ]);
  return { success: "Claim type saved." };
}

export async function deleteClaimType(claimTypeId: string): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();
  const supabase = await createClient();

  const { count, error: countError } = await supabase
    .from("claims")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("claim_type_id", claimTypeId);

  if (countError) return { error: countError.message };
  if ((count ?? 0) > 0) {
    return { error: "Cannot delete a claim type that has existing claims." };
  }

  const { error } = await supabase
    .from("claim_types")
    .delete()
    .eq("id", claimTypeId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/claim-types"]);
  return { success: "Claim type deleted." };
}

function parseFieldSchemaJson(raw: string) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function createAssetCategoryAction(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");

  const parsed = createAssetCategorySchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim() || null,
    sortOrder: String(formData.get("sortOrder") ?? "0").trim(),
    isActive: readCheckbox(formData, "isActive"),
    fieldSchema: parseFieldSchemaJson(String(formData.get("fieldSchemaJson") ?? "[]")),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid category details." };
  }

  try {
    await createAssetCategory(parsed.data);
    revalidateOrg(["/hr/organization/asset-categories", "/hr/organization"]);
    redirect("/hr/organization/asset-categories");
  } catch (error) {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
    return { error: error instanceof Error ? error.message : "Failed to create category." };
  }
}

export async function updateAssetCategoryAction(
  categoryId: string,
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");

  const parsed = updateAssetCategorySchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim() || null,
    sortOrder: String(formData.get("sortOrder") ?? "0").trim(),
    isActive: readCheckbox(formData, "isActive"),
    fieldSchema: parseFieldSchemaJson(String(formData.get("fieldSchemaJson") ?? "[]")),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid category details." };
  }

  try {
    await updateAssetCategory(categoryId, parsed.data);
    revalidateOrg([
      "/hr/organization/asset-categories",
      `/hr/organization/asset-categories/${categoryId}/edit`,
      "/hr/organization",
    ]);
    return { success: "Category saved." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to update category." };
  }
}

export async function upsertRosterEntryAction(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const organizationId = await getOrganizationId();

  const parsed = createRosterEntrySchema.safeParse({
    employeeId: String(formData.get("employeeId") ?? ""),
    shiftId: String(formData.get("shiftId") ?? ""),
    workDate: String(formData.get("workDate") ?? ""),
    notes: String(formData.get("notes") ?? "").trim() || null,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid roster assignment." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("roster_entries").upsert(
    {
      organization_id: organizationId,
      employee_id: parsed.data.employeeId,
      shift_id: parsed.data.shiftId,
      work_date: parsed.data.workDate,
      notes: parsed.data.notes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "organization_id,employee_id,work_date" },
  );

  if (error) return { error: error.message };

  const weekStart = String(formData.get("weekStart") ?? "");
  const branchId = String(formData.get("branchId") ?? "");
  revalidateOrg(["/hr/organization/rosters", `/hr/organization/rosters?weekStart=${weekStart}${branchId ? `&branchId=${branchId}` : ""}`, "/employee/schedule"]);
  return { success: "Roster assignment saved." };
}

export async function createLeaveBlackout(
  _prevState: OrgActionState,
  formData: FormData,
): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const { requireProfessionalTier } = await import("@/lib/entitlements");
  await requireProfessionalTier();

  const organizationId = await getOrganizationId();
  const name = String(formData.get("name") ?? "").trim();
  const startDate = String(formData.get("startDate") ?? "").trim();
  const endDate = String(formData.get("endDate") ?? "").trim();
  const leaveTypeIds = formData.getAll("leaveTypeIds").map((value) => String(value));

  if (!name || !startDate || !endDate) {
    return { error: "Name, start date, and end date are required." };
  }
  if (endDate < startDate) {
    return { error: "End date must be on or after start date." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("leave_blackout_periods").insert({
    organization_id: organizationId,
    name,
    start_date: startDate,
    end_date: endDate,
    leave_type_ids: leaveTypeIds.length ? leaveTypeIds : null,
  });

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/leave-blackouts", "/hr/leave"]);
  return { success: "Blackout period added." };
}

export async function deleteLeaveBlackout(blackoutId: string): Promise<OrgActionState> {
  await requireRole("hr_administrator");
  const { requireProfessionalTier } = await import("@/lib/entitlements");
  await requireProfessionalTier();

  const organizationId = await getOrganizationId();
  const supabase = await createClient();
  const { error } = await supabase
    .from("leave_blackout_periods")
    .delete()
    .eq("id", blackoutId)
    .eq("organization_id", organizationId);

  if (error) return { error: error.message };

  revalidateOrg(["/hr/organization/leave-blackouts", "/hr/leave"]);
  return { success: "Blackout period deleted." };
}
