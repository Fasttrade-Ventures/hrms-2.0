import { requireRole } from "@/lib/auth/session";
import {
  requireOrganizationId,
  requireOrganizationIdForWrite,
} from "@/lib/auth/organization-context";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  assertEnrollmentDates,
  cleanPromoCode,
  isBenefitPerkCategory,
  isBenefitPlanCategory,
  isEnrollmentCurrent,
  parseDependentsCount,
  parseIsoDate,
  parseMoneyInput,
  todayInKualaLumpur,
  type BenefitPerkCategory,
  type BenefitPlanCategory,
} from "./plan-rules";

export type BenefitRecord = {
  id: string;
  title: string;
  description: string;
  discountText: string;
  url: string | null;
  active: boolean;
  category: BenefitPerkCategory;
  promoCode: string;
};

export type StaffBenefit = {
  id: string;
  title: string;
  description: string;
  discountText: string;
  url: string | null;
  category: BenefitPerkCategory;
  promoCode: string;
};

export type BenefitPlanRecord = {
  id: string;
  name: string;
  category: BenefitPlanCategory;
  provider: string;
  policyNumber: string;
  annualLimit: number | null;
  employerMonthly: number | null;
  employeeMonthly: number | null;
  coverageSummary: string;
  active: boolean;
  currentEnrolled: number;
};

export type BenefitEnrollmentRecord = {
  id: string;
  planId: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  memberNumber: string;
  dependentsCount: number;
  effectiveDate: string;
  endDate: string | null;
  notes: string;
  current: boolean;
};

export type StaffBenefitPlan = {
  enrollmentId: string;
  planId: string;
  name: string;
  category: BenefitPlanCategory;
  provider: string;
  policyNumber: string;
  annualLimit: number | null;
  employerMonthly: number | null;
  employeeMonthly: number | null;
  coverageSummary: string;
  memberNumber: string;
  dependentsCount: number;
  effectiveDate: string;
};

export type EmployeeOption = {
  id: string;
  name: string;
  employeeNumber: string;
};

export type BenefitsAdminData = {
  perks: BenefitRecord[];
  plans: BenefitPlanRecord[];
  enrollments: BenefitEnrollmentRecord[];
  employees: EmployeeOption[];
  today: string;
};

export type BenefitPlanInput = {
  name: string;
  category: string;
  provider: string;
  policyNumber: string;
  annualLimit: string;
  employerMonthly: string;
  employeeMonthly: string;
  coverageSummary: string;
  active: boolean;
};

export type BenefitPerkInput = {
  title: string;
  description: string;
  discountText: string;
  url: string;
  category: string;
  promoCode: string;
  active: boolean;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADMIN_ROLES = ["hr_administrator", "organization_owner"] as const;

function requireUuid(id: string, message: string): string {
  if (!UUID_PATTERN.test(id)) throw new Error(message);
  return id;
}

function cleanText(value: string, limit: number, label: string): string {
  const trimmed = value.trim();
  if (trimmed.length > limit) {
    throw new Error(`${label} must be ${limit} characters or fewer.`);
  }
  return trimmed;
}

function cleanUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 2000) {
    throw new Error("Link must be 2000 characters or fewer.");
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Enter a link starting with https://.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Enter a link starting with https://.");
  }
  return url.toString();
}

function cleanPerkCategory(value: string): BenefitPerkCategory {
  if (!isBenefitPerkCategory(value)) throw new Error("Choose a perk category.");
  return value;
}

function cleanPlanCategory(value: string): BenefitPlanCategory {
  if (!isBenefitPlanCategory(value)) throw new Error("Choose a plan category.");
  return value;
}

function uniqueViolation(error: { code?: string; message: string }): Error {
  if (error.code === "23505") {
    return new Error("This employee already has an open enrollment in this plan. End it first.");
  }
  return new Error(error.message);
}

// ---------- Company perks ----------

async function listPerkRows(organizationId: string): Promise<BenefitRecord[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_benefits")
    .select("id, title, description, discount_text, url, active, category, promo_code, created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    discountText: row.discount_text ?? "",
    url: row.url,
    active: row.active,
    category: isBenefitPerkCategory(row.category) ? row.category : "Other",
    promoCode: row.promo_code ?? "",
  }));
}

function parsePerkInput(input: BenefitPerkInput) {
  const title = cleanText(input.title, 120, "Title");
  if (!title) throw new Error("Enter a title.");
  return {
    title,
    description: cleanText(input.description, 1000, "Description"),
    discount_text: cleanText(input.discountText, 200, "Discount"),
    url: cleanUrl(input.url),
    category: cleanPerkCategory(input.category),
    promo_code: cleanPromoCode(input.promoCode),
    active: input.active,
  };
}

export async function createEmployeeBenefit(input: BenefitPerkInput): Promise<void> {
  await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationIdForWrite();
  const admin = createAdminClient();
  const { error } = await admin
    .from("employee_benefits")
    .insert({ organization_id: organizationId, ...parsePerkInput(input) });
  if (error) throw new Error(error.message);
}

export async function updateEmployeeBenefit(id: string, input: BenefitPerkInput): Promise<void> {
  await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationIdForWrite();
  requireUuid(id, "Perk not found.");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_benefits")
    .update({ ...parsePerkInput(input), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Perk not found.");
}

export async function deleteEmployeeBenefit(id: string): Promise<void> {
  await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationIdForWrite();
  requireUuid(id, "Perk not found.");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_benefits")
    .delete()
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Perk not found.");
}

export async function setEmployeeBenefitActive(id: string, active: boolean): Promise<void> {
  await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationIdForWrite();
  requireUuid(id, "Perk not found.");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_benefits")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Perk not found.");
}

// ---------- Benefit plans and enrollments (HR) ----------

function parsePlanInput(input: BenefitPlanInput) {
  const name = cleanText(input.name, 120, "Plan name");
  if (!name) throw new Error("Enter a plan name.");
  return {
    name,
    category: cleanPlanCategory(input.category),
    provider: cleanText(input.provider, 120, "Provider"),
    policy_number: cleanText(input.policyNumber, 60, "Policy number"),
    annual_limit: parseMoneyInput(input.annualLimit, "Annual limit"),
    employer_monthly: parseMoneyInput(input.employerMonthly, "Employer contribution"),
    employee_monthly: parseMoneyInput(input.employeeMonthly, "Employee contribution"),
    coverage_summary: cleanText(input.coverageSummary, 1000, "Coverage summary"),
    active: input.active,
  };
}

export async function createBenefitPlan(input: BenefitPlanInput): Promise<string> {
  const session = await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationIdForWrite();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("benefit_plans")
    .insert({
      organization_id: organizationId,
      created_by: session.user.id,
      ...parsePlanInput(input),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function updateBenefitPlan(id: string, input: BenefitPlanInput): Promise<void> {
  await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationIdForWrite();
  requireUuid(id, "Plan not found.");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("benefit_plans")
    .update({ ...parsePlanInput(input), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Plan not found.");
}

export async function setBenefitPlanActive(id: string, active: boolean): Promise<void> {
  await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationIdForWrite();
  requireUuid(id, "Plan not found.");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("benefit_plans")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Plan not found.");
}

export async function assignBenefitEnrollment(input: {
  planId: string;
  employeeId: string;
  memberNumber: string;
  dependents: string;
  effectiveDate: string;
  notes: string;
}): Promise<void> {
  const session = await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationIdForWrite();
  const planId = requireUuid(input.planId, "Plan not found.");
  const employeeId = requireUuid(input.employeeId, "Choose an employee.");
  const effectiveDate = parseIsoDate(input.effectiveDate, "Start date");
  const admin = createAdminClient();

  const { data: plan, error: planError } = await admin
    .from("benefit_plans")
    .select("id, active")
    .eq("id", planId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (planError) throw new Error(planError.message);
  if (!plan) throw new Error("Plan not found.");
  if (!plan.active) throw new Error("Show the plan to staff before assigning employees.");

  const { data: employee, error: employeeError } = await admin
    .from("employees")
    .select("id")
    .eq("id", employeeId)
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .maybeSingle();
  if (employeeError) throw new Error(employeeError.message);
  if (!employee) throw new Error("Choose an active employee.");

  const { error } = await admin.from("benefit_enrollments").insert({
    organization_id: organizationId,
    plan_id: planId,
    employee_id: employeeId,
    member_number: cleanText(input.memberNumber, 60, "Member number"),
    dependents_count: parseDependentsCount(input.dependents),
    effective_date: effectiveDate,
    notes: cleanText(input.notes, 500, "Notes"),
    created_by: session.user.id,
  });
  if (error) throw uniqueViolation(error);
}

export async function endBenefitEnrollment(enrollmentId: string, endDateInput: string): Promise<void> {
  await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationIdForWrite();
  const id = requireUuid(enrollmentId, "Enrollment not found.");
  const endDate = parseIsoDate(endDateInput, "End date");
  const admin = createAdminClient();

  const { data: row, error: readError } = await admin
    .from("benefit_enrollments")
    .select("id, effective_date, end_date")
    .eq("id", id)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!row) throw new Error("Enrollment not found.");
  if (row.end_date) throw new Error("This enrollment has already ended.");
  assertEnrollmentDates(row.effective_date, endDate);

  const { error } = await admin
    .from("benefit_enrollments")
    .update({ end_date: endDate, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", organizationId);
  if (error) throw new Error(error.message);
}

async function listEnrollmentRows(
  organizationId: string,
  today: string,
): Promise<BenefitEnrollmentRecord[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("benefit_enrollments")
    .select(
      "id, plan_id, employee_id, member_number, dependents_count, effective_date, end_date, notes, employees(full_name, employee_number)",
    )
    .eq("organization_id", organizationId)
    .order("effective_date", { ascending: false });
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const employee = row.employees as unknown as { full_name: string; employee_number: string } | null;
    return {
      id: row.id,
      planId: row.plan_id,
      employeeId: row.employee_id,
      employeeName: employee?.full_name ?? "Former employee",
      employeeNumber: employee?.employee_number ?? "",
      memberNumber: row.member_number ?? "",
      dependentsCount: row.dependents_count ?? 0,
      effectiveDate: row.effective_date,
      endDate: row.end_date,
      notes: row.notes ?? "",
      current: isEnrollmentCurrent(
        { effective_date: row.effective_date, end_date: row.end_date },
        today,
      ),
    };
  });
}

export async function listBenefitsForHr(): Promise<BenefitsAdminData> {
  await requireRole(...ADMIN_ROLES);
  const organizationId = await requireOrganizationId();
  const today = todayInKualaLumpur();
  const admin = createAdminClient();

  const [perkRows, planResult, enrollments, employeeResult] = await Promise.all([
    listPerkRows(organizationId),
    admin
      .from("benefit_plans")
      .select(
        "id, name, category, provider, policy_number, annual_limit, employer_monthly, employee_monthly, coverage_summary, active, created_at",
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: true }),
    listEnrollmentRows(organizationId, today),
    admin
      .from("employees")
      .select("id, full_name, employee_number")
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .order("full_name", { ascending: true }),
  ]);

  if (planResult.error) throw new Error(planResult.error.message);
  if (employeeResult.error) throw new Error(employeeResult.error.message);

  const plans: BenefitPlanRecord[] = (planResult.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    category: isBenefitPlanCategory(row.category) ? row.category : "Other",
    provider: row.provider ?? "",
    policyNumber: row.policy_number ?? "",
    annualLimit: row.annual_limit === null ? null : Number(row.annual_limit),
    employerMonthly: row.employer_monthly === null ? null : Number(row.employer_monthly),
    employeeMonthly: row.employee_monthly === null ? null : Number(row.employee_monthly),
    coverageSummary: row.coverage_summary ?? "",
    active: row.active,
    currentEnrolled: enrollments.filter((e) => e.planId === row.id && e.current).length,
  }));

  return {
    perks: perkRows.slice().reverse(),
    plans: plans.slice().reverse(),
    enrollments,
    employees: (employeeResult.data ?? []).map((row) => ({
      id: row.id,
      name: row.full_name,
      employeeNumber: row.employee_number,
    })),
    today,
  };
}

// ---------- Employee view ----------

export async function listBenefitsForEmployee(): Promise<{
  plans: StaffBenefitPlan[];
  perks: StaffBenefit[];
}> {
  const { organizationId, employeeId } = await requireEmployeeContext();
  const today = todayInKualaLumpur();
  const admin = createAdminClient();

  const [perkRows, enrollmentResult] = await Promise.all([
    listPerkRows(organizationId),
    admin
      .from("benefit_enrollments")
      .select(
        "id, plan_id, member_number, dependents_count, effective_date, end_date, benefit_plans(id, name, category, provider, policy_number, annual_limit, employer_monthly, employee_monthly, coverage_summary, active)",
      )
      .eq("organization_id", organizationId)
      .eq("employee_id", employeeId)
      .order("effective_date", { ascending: false }),
  ]);
  if (enrollmentResult.error) throw new Error(enrollmentResult.error.message);

  const plans: StaffBenefitPlan[] = [];
  for (const row of enrollmentResult.data ?? []) {
    const plan = row.benefit_plans as unknown as {
      id: string;
      name: string;
      category: string;
      provider: string;
      policy_number: string;
      annual_limit: number | string | null;
      employer_monthly: number | string | null;
      employee_monthly: number | string | null;
      coverage_summary: string;
      active: boolean;
    } | null;
    if (!plan || !plan.active) continue;
    if (!isEnrollmentCurrent({ effective_date: row.effective_date, end_date: row.end_date }, today)) {
      continue;
    }
    plans.push({
      enrollmentId: row.id,
      planId: plan.id,
      name: plan.name,
      category: isBenefitPlanCategory(plan.category) ? plan.category : "Other",
      provider: plan.provider ?? "",
      policyNumber: plan.policy_number ?? "",
      annualLimit: plan.annual_limit === null ? null : Number(plan.annual_limit),
      employerMonthly: plan.employer_monthly === null ? null : Number(plan.employer_monthly),
      employeeMonthly: plan.employee_monthly === null ? null : Number(plan.employee_monthly),
      coverageSummary: plan.coverage_summary ?? "",
      memberNumber: row.member_number ?? "",
      dependentsCount: row.dependents_count ?? 0,
      effectiveDate: row.effective_date,
    });
  }

  const perks: StaffBenefit[] = perkRows
    .filter((row) => row.active)
    .reverse()
    .map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      discountText: row.discountText,
      url: row.url,
      category: row.category,
      promoCode: row.promoCode,
    }));

  return { plans, perks };
}
