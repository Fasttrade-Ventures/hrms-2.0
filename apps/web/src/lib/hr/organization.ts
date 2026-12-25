import { cookies } from "next/headers";

import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ListHolidaysInput } from "@hrms/validation";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { loadOrganizationCountry } from "@/lib/payroll/organization-country";
import { orgTimezoneForCountry } from "@/lib/datetime/org-timezone";

export async function getOrganizationId(): Promise<string> {
  return requireOrganizationId();
}

export async function getOrganizationCountry(): Promise<"MY" | "AU"> {
  // Mark the route dynamic for `next build`, then soft-fallback when org
  // context is unavailable (e.g. CI build without DEFAULT_ORGANIZATION_ID).
  await cookies();
  try {
    const organizationId = await requireOrganizationId();
    const supabase = await createClient();
    return loadOrganizationCountry(supabase, organizationId);
  } catch {
    return "MY";
  }
}

/** The time zone saved on the organization, or the country default when none is set. */
export async function getOrganizationTimezone(): Promise<string> {
  await cookies();
  try {
    const organizationId = await requireOrganizationId();
    const supabase = await createClient();
    const { data } = await supabase
      .from("organizations")
      .select("country, timezone")
      .eq("id", organizationId)
      .maybeSingle();
    const saved = String(data?.timezone ?? "").trim();
    if (saved) return saved;
    return orgTimezoneForCountry(data?.country === "AU" ? "AU" : "MY", null);
  } catch {
    return orgTimezoneForCountry("MY", null);
  }
}

export type OrgHubModule = {
  id: string;
  typeLabel: string;
  typeTone: "accent" | "success" | "warning" | "danger";
  title: string;
  subtitle: string;
  details: string;
  href: string;
  count: number;
};

export type OrgHubData = {
  branchCount: number;
  departmentCount: number;
  positionCount: number;
  shiftCount: number;
  holidayCount: number;
  leaveTypeCount: number;
  assetCategoryCount: number;
  approvalWorkflowCount: number;
  modules: OrgHubModule[];
};

export type BranchRow = {
  id: string;
  name: string;
  address: string | null;
  state: string | null;
  weekendMode: "sat_sun" | "fri_sat" | "sun_only";
  payrollCutoffDay: number;
  hrdfEnabled: boolean;
  hrdfRegistrationNumber: string | null;
  hrdfRate: number;
  lindungEnabled: boolean;
  epfEmployerNumber: string | null;
  socsoEmployerCode: string | null;
  lhdnEmployerNumber: string | null;
  epfWageRounding: "none" | "ceil_rm50";
  lindungEmployerRate: number;
  geofenceEnabled: boolean;
  latitude: number | null;
  longitude: number | null;
  geofenceRadiusM: number;
  geofenceOutsideAction: "flag" | "block";
  employeeCount: number;
  createdAt: string;
};

export type BranchImportOption = {
  id: string;
  name: string;
  state: string | null;
};

export type DepartmentRow = {
  id: string;
  name: string;
  branchId: string | null;
  branchName: string | null;
  employeeCount: number;
  createdAt: string;
};

export type PositionRow = {
  id: string;
  title: string;
  departmentId: string | null;
  departmentName: string | null;
  description: string | null;
  isActive: boolean;
  employeeCount: number;
  createdAt: string;
  updatedAt?: string;
};

export type ShiftRow = {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  employeeCount: number;
  createdAt: string;
};

export type HolidayBranchFilter = {
  id: string;
  name: string;
  count: number;
};

export type HolidayDirectory = {
  holidays: HolidayRow[];
  total: number;
  yearTotal: number;
  page: number;
  pageSize: number;
  orgWideCount: number;
  branchFilters: HolidayBranchFilter[];
};

export type LeaveTypeRow = {
  id: string;
  name: string;
  entitlementDays: number;
  requiresAttachment: boolean;
  isUnpaid: boolean;
  accrualFrequency: "none" | "monthly" | "yearly";
  monthlyAccrualRate: number;
  carryForwardEnabled: boolean;
  maxCarryForwardDays: number;
  carryForwardExpiryMonths: number | null;
  carryForwardExpiryCutoffDate: string | null;
  requestCount: number;
  createdAt: string;
};

function weekendLabel(mode: BranchRow["weekendMode"]) {
  switch (mode) {
    case "fri_sat":
      return "Fri–Sat";
    case "sun_only":
      return "Sun only";
    default:
      return "Sat–Sun";
  }
}

function formatTime(value: string) {
  return value.slice(0, 5);
}

export async function getOrgHubData(): Promise<OrgHubData> {
  await requireRole("hr_administrator");
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();
  const year = new Date().getFullYear();

  const { data: orgRow } = await supabase
    .from("organizations")
    .select("product_tier")
    .eq("id", organizationId)
    .maybeSingle();
  const productTier = orgRow?.product_tier ?? "enterprise";

  const [branches, departments, positions, shifts, holidays, leaveTypes, assetCategories, approvalWorkflows] =
    await Promise.all([
      supabase
        .from("branches")
        .select("id, name", { count: "exact" })
        .eq("organization_id", organizationId),
      supabase
        .from("departments")
        .select("id, name", { count: "exact" })
        .eq("organization_id", organizationId),
      supabase
        .from("positions")
        .select("id, title", { count: "exact" })
        .eq("organization_id", organizationId),
      supabase
        .from("shifts")
        .select("id, name", { count: "exact" })
        .eq("organization_id", organizationId),
      supabase
        .from("holidays")
        .select("id", { count: "exact" })
        .eq("organization_id", organizationId)
        .gte("holiday_date", `${year}-01-01`)
        .lte("holiday_date", `${year}-12-31`),
      supabase
        .from("leave_types")
        .select("id, name", { count: "exact" })
        .eq("organization_id", organizationId),
      supabase
        .from("asset_categories")
        .select("id, name", { count: "exact" })
        .eq("organization_id", organizationId),
      supabase
        .from("approval_workflows")
        .select("id, name", { count: "exact" })
        .eq("organization_id", organizationId),
    ]);

  if (branches.error) throw new Error(branches.error.message);
  if (departments.error) throw new Error(departments.error.message);
  if (positions.error && !positions.error.message.includes("relation \"public.positions\" does not exist")) {
    throw new Error(positions.error.message);
  }
  if (shifts.error) throw new Error(shifts.error.message);
  if (holidays.error) throw new Error(holidays.error.message);
  if (leaveTypes.error) throw new Error(leaveTypes.error.message);
  if (assetCategories.error) throw new Error(assetCategories.error.message);
  if (approvalWorkflows?.error) throw new Error(approvalWorkflows.error.message);

  const branchCount = branches.count ?? branches.data?.length ?? 0;
  const departmentCount = departments.count ?? departments.data?.length ?? 0;
  const positionCount = positions.count ?? positions.data?.length ?? 0;
  const shiftCount = shifts.count ?? shifts.data?.length ?? 0;
  const holidayCount = holidays.count ?? holidays.data?.length ?? 0;
  const leaveTypeCount = leaveTypes.count ?? leaveTypes.data?.length ?? 0;
  const assetCategoryCount = assetCategories.count ?? assetCategories.data?.length ?? 0;
  const approvalWorkflowCount = approvalWorkflows?.count ?? approvalWorkflows?.data?.length ?? 0;

  const branchNames = (branches.data ?? []).map((row) => row.name).slice(0, 3).join(" · ") || "No branches yet";
  const deptNames = (departments.data ?? []).map((row) => row.name).slice(0, 4).join(" · ") || "No departments yet";
  const posNames = (positions.data ?? []).map((row) => row.title).slice(0, 4).join(" · ") || "No positions yet";
  const shiftNames = (shifts.data ?? []).map((row) => row.name).slice(0, 2).join(" · ") || "No shifts yet";
  const leaveNames = (leaveTypes.data ?? []).map((row) => row.name).slice(0, 3).join(" · ") || "No leave types yet";
  const assetCategoryNames =
    (assetCategories.data ?? []).map((row) => row.name).slice(0, 3).join(" · ") || "No categories yet";

  return {
    branchCount,
    departmentCount,
    positionCount,
    shiftCount,
    holidayCount,
    leaveTypeCount,
    assetCategoryCount,
    approvalWorkflowCount,
    modules: [
      {
        id: "branches",
        typeLabel: "Branches",
        typeTone: "accent",
        title: "Branch sites",
        subtitle: `${branchCount} location${branchCount === 1 ? "" : "s"}`,
        details: branchNames,
        href: "/hr/organization/branches",
        count: branchCount,
      },
      {
        id: "departments",
        typeLabel: "Depts",
        typeTone: "success",
        title: "Departments",
        subtitle: `${departmentCount} team${departmentCount === 1 ? "" : "s"}`,
        details: deptNames,
        href: "/hr/organization/departments",
        count: departmentCount,
      },
      {
        id: "positions",
        typeLabel: "Positions",
        typeTone: "accent",
        title: "Positions & Roles",
        subtitle: `${positionCount} role${positionCount === 1 ? "" : "s"}`,
        details: posNames,
        href: "/hr/organization/positions",
        count: positionCount,
      },
      {
        id: "shifts",
        typeLabel: "Shifts",
        typeTone: "accent" as const,
        title: "Work shifts",
        subtitle: `${shiftCount} pattern${shiftCount === 1 ? "" : "s"}`,
        details: shiftNames,
        href: "/hr/organization/shifts",
        count: shiftCount,
      },
      ...(productTier !== "core"
        ? [
            {
              id: "rosters",
              typeLabel: "Rosters",
              typeTone: "success" as const,
              title: "Work rosters",
              subtitle: "Weekly schedules",
              details: "Assign shifts to employees by day",
              href: "/hr/organization/rosters",
              count: shiftCount,
            } satisfies OrgHubModule,
          ]
        : []),
      {
        id: "holidays",
        typeLabel: "Holiday",
        typeTone: "warning",
        title: "Holiday calendar",
        subtitle: `${year} gazette`,
        details: `${holidayCount} public + company day${holidayCount === 1 ? "" : "s"}`,
        href: "/hr/organization/holidays",
        count: holidayCount,
      },
      {
        id: "leave-types",
        typeLabel: "Leave",
        typeTone: "danger",
        title: "Leave types",
        subtitle: `${leaveTypeCount} polic${leaveTypeCount === 1 ? "y" : "ies"}`,
        details: leaveNames,
        href: "/hr/organization/leave-types",
        count: leaveTypeCount,
      },
      {
        id: "approval-workflows",
        typeLabel: "Approvals",
        typeTone: "accent",
        title: "Approval workflows",
        subtitle: `${approvalWorkflowCount} workflow${approvalWorkflowCount === 1 ? "" : "s"}`,
        details: "Multi-stage chains and timeout escalation rules",
        href: "/hr/organization/approval-workflows",
        count: approvalWorkflowCount,
      },
      {
        id: "asset-categories",
        typeLabel: "Assets",
        typeTone: "accent",
        title: "Asset categories",
        subtitle: `${assetCategoryCount} categor${assetCategoryCount === 1 ? "y" : "ies"}`,
        details: assetCategoryNames,
        href: "/hr/organization/asset-categories",
        count: assetCategoryCount,
      },
    ],
  };
}

export async function listBranches(): Promise<BranchRow[]> {
  await requireRole("hr_administrator");
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  const [{ data, error }, { data: employees, error: employeeError }] = await Promise.all([
    supabase
      .from("branches")
      .select(
        "id, name, address, state, weekend_mode, payroll_cutoff_day, hrdf_enabled, hrdf_registration_number, hrdf_rate, lindung_enabled, epf_employer_number, socso_employer_code, lhdn_employer_number, epf_wage_rounding, lindung_employer_rate, geofence_enabled, latitude, longitude, geofence_radius_m, geofence_outside_action, created_at",
      )
      .eq("organization_id", organizationId)
      .order("name"),
    supabase.from("employees").select("branch_id").eq("organization_id", organizationId),
  ]);

  if (error) throw new Error(error.message);
  if (employeeError) throw new Error(employeeError.message);

  const counts = new Map<string, number>();
  for (const row of employees ?? []) {
    if (!row.branch_id) continue;
    counts.set(row.branch_id, (counts.get(row.branch_id) ?? 0) + 1);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    address: row.address ?? null,
    state: row.state ?? null,
    weekendMode: row.weekend_mode,
    payrollCutoffDay: row.payroll_cutoff_day,
    hrdfEnabled: row.hrdf_enabled,
    hrdfRegistrationNumber: row.hrdf_registration_number ?? null,
    hrdfRate: Number(row.hrdf_rate ?? 0.01),
    lindungEnabled: row.lindung_enabled,
    epfEmployerNumber: row.epf_employer_number ?? null,
    socsoEmployerCode: row.socso_employer_code ?? null,
    lhdnEmployerNumber: row.lhdn_employer_number ?? null,
    epfWageRounding: row.epf_wage_rounding === "ceil_rm50" ? "ceil_rm50" : "none",
    lindungEmployerRate: Number(row.lindung_employer_rate ?? 0),
    geofenceEnabled: row.geofence_enabled ?? false,
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    geofenceRadiusM: row.geofence_radius_m ?? 100,
    geofenceOutsideAction: (row.geofence_outside_action === "block" ? "block" : "flag") as "flag" | "block",
    employeeCount: counts.get(row.id) ?? 0,
    createdAt: row.created_at,
  }));
}

export async function getBranch(branchId: string): Promise<BranchRow | null> {
  const branches = await listBranches();
  return branches.find((row) => row.id === branchId) ?? null;
}

export async function listDepartments(): Promise<DepartmentRow[]> {
  await requireRole("hr_administrator", "branch_admin");
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  const [{ data, error }, { data: employees, error: employeeError }] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name, branch_id, created_at, branches(name)")
      .eq("organization_id", organizationId)
      .order("name"),
    supabase.from("employees").select("department_id").eq("organization_id", organizationId),
  ]);

  if (error) throw new Error(error.message);
  if (employeeError) throw new Error(employeeError.message);

  const counts = new Map<string, number>();
  for (const row of employees ?? []) {
    if (!row.department_id) continue;
    counts.set(row.department_id, (counts.get(row.department_id) ?? 0) + 1);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    branchId: row.branch_id,
    branchName: (row.branches as { name?: string } | null)?.name ?? null,
    employeeCount: counts.get(row.id) ?? 0,
    createdAt: row.created_at,
  }));
}

export async function getDepartment(departmentId: string): Promise<DepartmentRow | null> {
  const departments = await listDepartments();
  return departments.find((row) => row.id === departmentId) ?? null;
}

export async function listPositions(): Promise<PositionRow[]> {
  await requireRole("hr_administrator", "branch_admin");
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  const [{ data, error }, { data: employees, error: employeeError }] = await Promise.all([
    supabase
      .from("positions")
      .select("id, title, department_id, description, is_active, created_at, updated_at, departments(name)")
      .eq("organization_id", organizationId)
      .order("title"),
    supabase.from("employees").select("position_id").eq("organization_id", organizationId),
  ]);

  if (error && !error.message.includes("relation \"public.positions\" does not exist")) {
    throw new Error(error.message);
  }
  if (employeeError) throw new Error(employeeError.message);

  const counts = new Map<string, number>();
  for (const row of employees ?? []) {
    if (row.position_id) {
      counts.set(row.position_id, (counts.get(row.position_id) ?? 0) + 1);
    }
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    departmentId: row.department_id,
    departmentName: (row.departments as { name?: string } | null)?.name ?? null,
    description: row.description ?? null,
    isActive: row.is_active ?? true,
    employeeCount: counts.get(row.id) ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function getPosition(positionId: string): Promise<PositionRow | null> {
  const positions = await listPositions();
  return positions.find((row) => row.id === positionId) ?? null;
}

export async function listShifts(): Promise<ShiftRow[]> {
  await requireRole("hr_administrator");
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  const [{ data, error }, { data: employees, error: employeeError }] = await Promise.all([
    supabase
      .from("shifts")
      .select("id, name, start_time, end_time, grace_minutes, created_at")
      .eq("organization_id", organizationId)
      .order("name"),
    supabase.from("employees").select("shift_id").eq("organization_id", organizationId),
  ]);

  if (error) throw new Error(error.message);
  if (employeeError) throw new Error(employeeError.message);

  const counts = new Map<string, number>();
  for (const row of employees ?? []) {
    if (!row.shift_id) continue;
    counts.set(row.shift_id, (counts.get(row.shift_id) ?? 0) + 1);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    startTime: formatTime(row.start_time),
    endTime: formatTime(row.end_time),
    graceMinutes: row.grace_minutes,
    employeeCount: counts.get(row.id) ?? 0,
    createdAt: row.created_at,
  }));
}

export async function getShift(shiftId: string): Promise<ShiftRow | null> {
  const shifts = await listShifts();
  return shifts.find((row) => row.id === shiftId) ?? null;
}

export type HolidayRow = {
  id: string;
  name: string;
  holidayDate: string;
  branchId: string | null;
  branchName: string | null;
  createdAt: string;
};

function compareHolidayRows(
  a: HolidayRow,
  b: HolidayRow,
  sort: ListHolidaysInput["sort"],
  order: ListHolidaysInput["order"],
) {
  const direction = order === "asc" ? 1 : -1;

  switch (sort) {
    case "name":
      return a.name.localeCompare(b.name) * direction;
    case "scope": {
      const aScope = a.branchName ?? "Org-wide";
      const bScope = b.branchName ?? "Org-wide";
      return aScope.localeCompare(bScope) * direction;
    }
    case "created":
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * direction;
    case "date":
    default:
      return a.holidayDate.localeCompare(b.holidayDate) * direction;
  }
}

async function fetchHolidaysForYear(year: number): Promise<HolidayRow[]> {
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  const { data, error } = await supabase
    .from("holidays")
    .select("id, name, holiday_date, branch_id, created_at, branches(name)")
    .eq("organization_id", organizationId)
    .gte("holiday_date", `${year}-01-01`)
    .lte("holiday_date", `${year}-12-31`);

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    holidayDate: row.holiday_date,
    branchId: row.branch_id,
    branchName: (row.branches as { name?: string } | null)?.name ?? null,
    createdAt: row.created_at,
  }));
}

export async function getHolidayDirectory(
  filters: ListHolidaysInput,
): Promise<HolidayDirectory> {
  await requireRole("hr_administrator");

  const allHolidays = await fetchHolidaysForYear(filters.year);
  const orgWideCount = allHolidays.filter((row) => !row.branchId).length;

  const branchCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const holiday of allHolidays) {
    if (!holiday.branchId || !holiday.branchName) continue;
    const current = branchCounts.get(holiday.branchId);
    if (current) {
      current.count += 1;
    } else {
      branchCounts.set(holiday.branchId, {
        id: holiday.branchId,
        name: holiday.branchName,
        count: 1,
      });
    }
  }

  let filtered = allHolidays;
  if (filters.branchId === "org-wide") {
    filtered = allHolidays.filter((row) => !row.branchId);
  } else if (filters.branchId !== "all") {
    filtered = allHolidays.filter((row) => row.branchId === filters.branchId);
  }

  const sorted = [...filtered].sort((a, b) =>
    compareHolidayRows(a, b, filters.sort, filters.order),
  );

  const total = sorted.length;
  const pageSize = filters.pageSize;
  const page = filters.page;
  const from = (page - 1) * pageSize;
  const holidays = sorted.slice(from, from + pageSize);

  return {
    holidays,
    total,
    yearTotal: allHolidays.length,
    page,
    pageSize,
    orgWideCount,
    branchFilters: [...branchCounts.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function listHolidays(year?: number): Promise<HolidayRow[]> {
  await requireRole("hr_administrator");
  const selectedYear = year ?? new Date().getFullYear();
  const rows = await fetchHolidaysForYear(selectedYear);
  return rows.sort((a, b) => a.holidayDate.localeCompare(b.holidayDate));
}

export async function getHoliday(holidayId: string): Promise<HolidayRow | null> {
  await requireRole("hr_administrator");
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  const { data, error } = await supabase
    .from("holidays")
    .select("id, name, holiday_date, branch_id, created_at, branches(name)")
    .eq("organization_id", organizationId)
    .eq("id", holidayId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    holidayDate: data.holiday_date,
    branchId: data.branch_id,
    branchName: (data.branches as { name?: string } | null)?.name ?? null,
    createdAt: data.created_at,
  };
}

export async function listLeaveTypes(): Promise<LeaveTypeRow[]> {
  await requireRole("hr_administrator", "branch_admin");
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  const [{ data, error }, { data: requests, error: requestError }] = await Promise.all([
    supabase
      .from("leave_types")
      .select("id, name, entitlement_days, requires_attachment, is_unpaid, accrual_frequency, monthly_accrual_rate, carry_forward_enabled, max_carry_forward_days, carry_forward_expiry_months, carry_forward_expiry_cutoff_date, created_at")
      .eq("organization_id", organizationId)
      .order("name"),
    supabase.from("leave_requests").select("leave_type_id").eq("organization_id", organizationId),
  ]);

  if (error) throw new Error(error.message);
  if (requestError) throw new Error(requestError.message);

  const counts = new Map<string, number>();
  for (const row of requests ?? []) {
    counts.set(row.leave_type_id, (counts.get(row.leave_type_id) ?? 0) + 1);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    entitlementDays: Number(row.entitlement_days ?? 0),
    requiresAttachment: row.requires_attachment,
    isUnpaid: row.is_unpaid,
    accrualFrequency: (row.accrual_frequency ?? "none") as "none" | "monthly" | "yearly",
    monthlyAccrualRate: Number(row.monthly_accrual_rate ?? 0),
    carryForwardEnabled: Boolean(row.carry_forward_enabled),
    maxCarryForwardDays: Number(row.max_carry_forward_days ?? 0),
    carryForwardExpiryMonths: row.carry_forward_expiry_months ?? null,
    carryForwardExpiryCutoffDate: row.carry_forward_expiry_cutoff_date ?? null,
    requestCount: counts.get(row.id) ?? 0,
    createdAt: row.created_at,
  }));
}

export async function getLeaveType(leaveTypeId: string): Promise<LeaveTypeRow | null> {
  const leaveTypes = await listLeaveTypes();
  return leaveTypes.find((row) => row.id === leaveTypeId) ?? null;
}

export type ClaimTypeRow = {
  id: string;
  name: string;
  maxAmount: number | null;
  payrollTreatment: "taxable" | "reimbursement" | "exclude";
  isMileage: boolean;
  ratePerKm: number | null;
  requiresReceipt: boolean;
  claimsCount: number;
  createdAt: string;
};

export async function listClaimTypesAdmin(): Promise<ClaimTypeRow[]> {
  await requireRole("hr_administrator", "branch_admin");
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  const [claimTypesRes, { data: claims, error: claimError }] = await Promise.all([
    supabase
      .from("claim_types")
      .select("id, name, max_amount, payroll_treatment, is_mileage, rate_per_km, requires_receipt, created_at")
      .eq("organization_id", organizationId)
      .order("name"),
    supabase.from("claims").select("claim_type_id").eq("organization_id", organizationId),
  ]);
  let data = claimTypesRes.data;
  let error = claimTypesRes.error;

  if (error && error.message.includes("requires_receipt")) {
    const fallback = await supabase
      .from("claim_types")
      .select("id, name, max_amount, payroll_treatment, is_mileage, rate_per_km, created_at")
      .eq("organization_id", organizationId)
      .order("name");
    data = (fallback.data ?? []).map((row) => ({
      ...row,
      requires_receipt: !row.is_mileage,
    })) as typeof data;
    error = fallback.error;
  }

  if (error) throw new Error(error.message);
  if (claimError) throw new Error(claimError.message);

  const counts = new Map<string, number>();
  for (const row of claims ?? []) {
    counts.set(row.claim_type_id, (counts.get(row.claim_type_id) ?? 0) + 1);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    maxAmount: row.max_amount != null ? Number(row.max_amount) : null,
    payrollTreatment: (row.payroll_treatment ?? "reimbursement") as ClaimTypeRow["payrollTreatment"],
    isMileage: Boolean(row.is_mileage),
    ratePerKm: row.rate_per_km != null ? Number(row.rate_per_km) : null,
    requiresReceipt: Boolean(row.requires_receipt),
    claimsCount: counts.get(row.id) ?? 0,
    createdAt: row.created_at,
  }));
}

export async function getClaimTypeAdmin(claimTypeId: string): Promise<ClaimTypeRow | null> {
  const claimTypes = await listClaimTypesAdmin();
  return claimTypes.find((row) => row.id === claimTypeId) ?? null;
}

export async function listBranchOptions(): Promise<Array<{ id: string; name: string }>> {
  const branches = await listBranchesForImport();
  return branches.map(({ id, name }) => ({ id, name }));
}

export async function listBranchesForImport(): Promise<BranchImportOption[]> {
  await requireRole("hr_administrator");
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  const { data, error } = await supabase
    .from("branches")
    .select("id, name, state")
    .eq("organization_id", organizationId)
    .order("name");

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    state: row.state ?? null,
  }));
}

export { weekendLabel, formatTime };
