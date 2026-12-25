/**
 * Seed an Australian demo tenant: company, employees with TFN/super/award details,
 * attendance, hour-based leave, claims and overtime for December 2026. AU-011 to AU-017
 * join on 1 December with one employee on each PAYG scale after scales 1 and 2.
 *
 * Usage:
 *   set -a && source apps/web/.env.local && set +a
 *   pnpm exec tsx scripts/seed-au-demo.ts
 *
 * Idempotent. Every write is scoped to the "Hirix AU Demo Pty Ltd" organization.
 */
import { organizationCompanySettingsSchema } from "@hrms/validation";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { orgTimezoneForCountry } from "../apps/web/src/lib/datetime/org-timezone";
import { bundledAwardPacks } from "../apps/web/src/lib/payroll/au/bundled";
import { provisionTenant } from "../apps/web/src/lib/platform/provision-tenant";
import { seedOrgCatalogs } from "../apps/web/src/lib/platform/seed-org-catalogs";

const COMPANY = "Hirix AU Demo Pty Ltd";
const ADMIN_EMAIL = "au.demo@hirix.ai";
const PASSWORD = "HirixAuDemo2026!";
const EMPLOYEE_LOGIN_EMAIL = "olivia.nguyen@au-demo.example.com";
const ABN = "51 824 753 556";
const STATE = "NSW";
const JOIN_DATE = "2026-07-01";
const PROTECTED_ORGANIZATION_IDS = new Set([
  "00000000-0000-4000-8000-000000000001",
  "007b6631-637c-4188-8a79-23a9d10de4f2",
]);

type Basis = "full_time" | "part_time" | "casual";
type AwardId = "MA000002" | "MA000004" | "MA000009";
type Shift = { weekday: number; start: string; end: string };

type DemoEmployee = {
  number: string;
  fullName: string;
  email: string;
  jobTitle: string;
  department: string;
  basis: Basis;
  annualSalary?: number;
  hourlyRate?: number;
  award?: { id: AwardId; classification: string };
  taxFreeThreshold: boolean;
  studyLoan: boolean;
  fund: { name: string; usi: string };
  shifts: Shift[];
  extraShifts?: Array<{ date: string; start: string; end: string }>;
  paygScale?: string;
  /** No TFN quoted: reported to the ATO as 000000000. */
  noTfn?: boolean;
  joinDate?: string;
};

const FUNDS = {
  australianSuper: { name: "AustralianSuper", usi: "STA0100AU" },
  rest: { name: "Rest Super", usi: "RES0103AU" },
  hostplus: { name: "Hostplus", usi: "HOS0100AU" },
};

const WEEKDAYS_9_TO_5: Shift[] = [1, 2, 3, 4, 5].map((weekday) => ({
  weekday,
  start: "09:00",
  end: "17:00",
}));

const EMPLOYEES: DemoEmployee[] = [
  {
    number: "AU-001",
    fullName: "Olivia Nguyen",
    email: EMPLOYEE_LOGIN_EMAIL,
    jobTitle: "Payroll Officer",
    department: "Finance",
    basis: "full_time",
    annualSalary: 85_000,
    taxFreeThreshold: true,
    studyLoan: true,
    fund: FUNDS.australianSuper,
    shifts: WEEKDAYS_9_TO_5,
  },
  {
    number: "AU-002",
    fullName: "Liam Smith",
    email: "liam.smith@au-demo.example.com",
    jobTitle: "Senior Accountant",
    department: "Finance",
    basis: "full_time",
    annualSalary: 110_000,
    taxFreeThreshold: true,
    studyLoan: false,
    fund: FUNDS.australianSuper,
    shifts: WEEKDAYS_9_TO_5,
  },
  {
    number: "AU-003",
    fullName: "Isla White",
    email: "isla.white@au-demo.example.com",
    jobTitle: "Software Engineer",
    department: "Operations",
    basis: "full_time",
    annualSalary: 140_000,
    taxFreeThreshold: true,
    studyLoan: true,
    fund: FUNDS.rest,
    shifts: WEEKDAYS_9_TO_5,
  },
  {
    number: "AU-004",
    fullName: "Charlotte Brown",
    email: "charlotte.brown@au-demo.example.com",
    jobTitle: "Office Administrator",
    department: "Operations",
    basis: "full_time",
    hourlyRate: 31.11,
    award: { id: "MA000002", classification: "L3" },
    taxFreeThreshold: true,
    studyLoan: false,
    fund: FUNDS.australianSuper,
    shifts: WEEKDAYS_9_TO_5,
  },
  {
    number: "AU-005",
    fullName: "Noah Wilson",
    email: "noah.wilson@au-demo.example.com",
    jobTitle: "Retail Sales Assistant",
    department: "Retail",
    basis: "part_time",
    hourlyRate: 27.81,
    award: { id: "MA000004", classification: "RE1" },
    taxFreeThreshold: true,
    studyLoan: false,
    fund: FUNDS.rest,
    shifts: [1, 3, 5].map((weekday) => ({ weekday, start: "09:00", end: "15:00" })),
  },
  {
    number: "AU-006",
    fullName: "Amelia Taylor",
    email: "amelia.taylor@au-demo.example.com",
    jobTitle: "Retail Assistant (Casual)",
    department: "Retail",
    basis: "casual",
    hourlyRate: 28.45,
    award: { id: "MA000004", classification: "RE2" },
    taxFreeThreshold: true,
    studyLoan: false,
    fund: FUNDS.rest,
    shifts: [
      { weekday: 4, start: "12:00", end: "20:00" },
      { weekday: 6, start: "09:00", end: "14:00" },
    ],
    extraShifts: ["2026-12-14", "2026-12-15", "2026-12-16"].map((date) => ({
      date,
      start: "10:00",
      end: "20:00",
    })),
  },
  {
    number: "AU-007",
    fullName: "Jack Martin",
    email: "jack.martin@au-demo.example.com",
    jobTitle: "Cook",
    department: "Hospitality",
    basis: "full_time",
    hourlyRate: 29.45,
    award: { id: "MA000009", classification: "L4" },
    taxFreeThreshold: true,
    studyLoan: false,
    fund: FUNDS.hostplus,
    shifts: [2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "10:00", end: "17:36" })),
  },
  {
    number: "AU-008",
    fullName: "Mia Anderson",
    email: "mia.anderson@au-demo.example.com",
    jobTitle: "Food and Beverage Attendant (Casual)",
    department: "Hospitality",
    basis: "casual",
    hourlyRate: 26.44,
    award: { id: "MA000009", classification: "L1" },
    taxFreeThreshold: false,
    studyLoan: false,
    fund: FUNDS.hostplus,
    shifts: [
      { weekday: 5, start: "17:00", end: "23:00" },
      { weekday: 0, start: "10:00", end: "16:00" },
    ],
  },
  {
    number: "AU-009",
    fullName: "Ethan Thomas",
    email: "ethan.thomas@au-demo.example.com",
    jobTitle: "Marketing Coordinator",
    department: "Operations",
    basis: "part_time",
    hourlyRate: 42,
    taxFreeThreshold: true,
    studyLoan: false,
    fund: FUNDS.australianSuper,
    shifts: [2, 4].map((weekday) => ({ weekday, start: "09:00", end: "16:36" })),
  },
  {
    number: "AU-010",
    fullName: "Ruby Harris",
    email: "ruby.harris@au-demo.example.com",
    jobTitle: "Venue Manager",
    department: "Hospitality",
    basis: "full_time",
    annualSalary: 78_000,
    taxFreeThreshold: true,
    studyLoan: false,
    fund: FUNDS.hostplus,
    shifts: WEEKDAYS_9_TO_5,
  },
  ...(
    [
      ["AU-011", "Lucas Rossi", "foreign_resident", 72_000, false],
      ["AU-012", "Grace Kelly", "no_tfn_resident", 60_000, true],
      ["AU-013", "Mateo Garcia", "no_tfn_foreign_resident", 60_000, true],
      ["AU-014", "Sophie Martin", "full_medicare_exemption", 90_000, false],
      ["AU-015", "Aisha Khan", "half_medicare_exemption", 90_000, false],
      ["AU-016", "Hannah Schmidt", "working_holiday_maker", 54_000, false],
      ["AU-017", "Kenji Sato", "working_holiday_maker_no_tfn", 54_000, true],
    ] as const
  ).map(([number, fullName, paygScale, annualSalary, noTfn]): DemoEmployee => ({
    number,
    fullName,
    email: `${fullName.toLowerCase().replace(" ", ".")}@au-demo.example.com`,
    jobTitle: "Operations Assistant",
    department: "Operations",
    basis: "full_time",
    annualSalary,
    taxFreeThreshold:
      paygScale === "full_medicare_exemption" || paygScale === "half_medicare_exemption",
    studyLoan: false,
    fund: FUNDS.australianSuper,
    shifts: WEEKDAYS_9_TO_5,
    paygScale,
    noTfn,
    joinDate: "2026-12-01",
  })),
];

const TFN_WEIGHTS = [1, 4, 3, 7, 5, 8, 6, 9, 10];

/** A 9-digit number that passes the ATO TFN check digit. For test data only. */
export function testTfn(seed: number): string {
  for (let offset = 0; offset < 1000; offset += 1) {
    const candidate = String(870_000_000 + seed * 1_013 + offset).padStart(9, "0");
    const sum = [...candidate].reduce(
      (total, digit, index) => total + Number(digit) * TFN_WEIGHTS[index]!,
      0,
    );
    if (sum % 11 === 0) return candidate;
  }
  throw new Error(`No test TFN for seed ${seed}.`);
}

function required<T>(value: T | null | undefined, message: string): T {
  if (value === null || value === undefined) throw new Error(message);
  return value;
}

async function check(promise: PromiseLike<{ error: { message: string } | null }>, label: string) {
  const { error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
}

async function findUserId(admin: SupabaseClient, email: string): Promise<string | null> {
  for (let page = 1; page < 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureOrganization(admin: SupabaseClient): Promise<string> {
  const { data: existing, error } = await admin
    .from("organizations")
    .select("id")
    .eq("name", COMPANY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (existing) return existing.id as string;

  if (await findUserId(admin, ADMIN_EMAIL)) {
    throw new Error(
      `${ADMIN_EMAIL} exists without the ${COMPANY} organization. Resolve it by hand.`,
    );
  }
  const { organizationId } = await provisionTenant(admin, {
    company: COMPANY,
    fullName: "AU Demo",
    email: ADMIN_EMAIL,
    password: PASSWORD,
    productTier: "enterprise",
  });
  console.log("Provisioned", organizationId);
  return organizationId;
}

/** Same writes as updateOwnerCompanySettings, without a signed-in owner. */
async function switchToAustralia(admin: SupabaseClient, organizationId: string) {
  const settings = organizationCompanySettingsSchema.parse({
    country: "AU",
    abn: ABN,
    state: STATE,
  });
  await check(
    admin
      .from("organizations")
      .update({
        country: settings.country,
        currency: settings.currency,
        abn: settings.abn,
        standard_day_hours: settings.standardDayHours,
        timezone: orgTimezoneForCountry(settings.country, settings.state),
        product_tier: "enterprise",
        updated_at: new Date().toISOString(),
      })
      .eq("id", organizationId),
    "organizations",
  );

  const { data: branches, error } = await admin
    .from("branches")
    .select("id")
    .eq("organization_id", organizationId)
    .order("created_at");
  if (error) throw new Error(error.message);
  const headOffice = required(branches?.[0], "Head office branch is missing.");
  await check(
    admin
      .from("branches")
      .update({ state: settings.state, name: "Sydney head office" })
      .eq("id", headOffice.id)
      .eq("organization_id", organizationId),
    "branches",
  );

  console.log("Catalogs", await seedOrgCatalogs(admin, organizationId, "AU"));
  return headOffice.id as string;
}

async function ensureDepartments(
  admin: SupabaseClient,
  organizationId: string,
  branchId: string,
): Promise<Map<string, string>> {
  const names = [...new Set(EMPLOYEES.map((employee) => employee.department)), "People & Culture"];
  const { data: existing, error } = await admin
    .from("departments")
    .select("id, name")
    .eq("organization_id", organizationId);
  if (error) throw new Error(error.message);
  const byName = new Map((existing ?? []).map((row) => [row.name as string, row.id as string]));
  for (const name of names) {
    if (byName.has(name)) continue;
    const { data, error: insertError } = await admin
      .from("departments")
      .insert({ organization_id: organizationId, branch_id: branchId, name })
      .select("id")
      .single();
    if (insertError || !data) throw new Error(insertError?.message ?? "departments");
    byName.set(name, data.id);
  }
  return byName;
}

async function awardPackIds(
  admin: SupabaseClient,
  organizationId: string,
): Promise<Map<AwardId, string>> {
  const { data, error } = await admin
    .from("award_packs")
    .select("id, checksum, payload")
    .eq("organization_id", organizationId);
  if (error) throw new Error(error.message);
  const current = new Set(bundledAwardPacks().map((bundled) => bundled.checksum));
  return new Map(
    (data ?? [])
      .filter((row) => current.has(row.checksum as string))
      .map((row) => [(row.payload as { id: AwardId }).id, row.id as string]),
  );
}

function auProfile(employee: DemoEmployee, index: number, packs: Map<AwardId, string>) {
  const hourly =
    employee.hourlyRate ?? Math.round(((employee.annualSalary ?? 0) / 52 / 38) * 100) / 100;
  return {
    country: "AU",
    state: STATE,
    city: "Sydney",
    postcode: "2000",
    address_line1: `${20 + index} George Street`,
    phone: `+61 4${String(12_345_670 + index * 7).padStart(8, "0")}`,
    pay_basis: employee.annualSalary ? "monthly" : "hourly",
    basic_salary: employee.annualSalary ? Math.round((employee.annualSalary / 12) * 100) / 100 : 0,
    bank_name: "Commonwealth Bank",
    bank_account_number: String(10_000_000 + index * 4_517),
    tax_number: employee.noTfn ? "000000000" : testTfn(index + 1),
    payg_scale: employee.paygScale ?? "standard",
    employment_basis: employee.basis,
    hourly_rate: hourly,
    award_pack_id: employee.award
      ? required(packs.get(employee.award.id), `Pack ${employee.award.id}`)
      : null,
    award_classification_code: employee.award?.classification ?? null,
    bsb: "062000",
    super_fund_name: employee.fund.name,
    super_usi: employee.fund.usi,
    super_member_number: String(40_000_000 + index * 1_231),
    tax_free_threshold: employee.taxFreeThreshold,
    study_loan: employee.studyLoan,
    epf_employee_rate: 0,
    epf_employer_rate: 0,
    eis_eligible: false,
  };
}

async function upsertCompensation(
  admin: SupabaseClient,
  organizationId: string,
  employeeId: string,
  employee: Pick<DemoEmployee, "annualSalary" | "hourlyRate">,
) {
  await check(
    admin.from("employee_compensation").upsert(
      {
        organization_id: organizationId,
        employee_id: employeeId,
        pay_basis: employee.annualSalary ? "monthly" : "hourly",
        basic_salary: employee.annualSalary
          ? Math.round((employee.annualSalary / 12) * 100) / 100
          : 0,
        hourly_rate: employee.hourlyRate ?? null,
      },
      { onConflict: "employee_id" },
    ),
    "employee_compensation",
  );
}

async function ensureAdminEmployee(
  admin: SupabaseClient,
  organizationId: string,
  branchId: string,
  departments: Map<string, string>,
): Promise<string> {
  const userId = required(await findUserId(admin, ADMIN_EMAIL), `${ADMIN_EMAIL} is missing.`);
  const { data: membership, error } = await admin
    .from("organization_memberships")
    .select("id, employee_id")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const member = required(membership, "Admin membership is missing.");
  await check(
    admin
      .from("organization_memberships")
      .update({ roles: ["hr_administrator", "manager", "employee"], branch_id: branchId })
      .eq("id", member.id),
    "organization_memberships",
  );

  const employeeId = member.employee_id as string;
  await check(
    admin
      .from("employees")
      .update({
        full_name: "AU Demo",
        job_title: "People & Culture Manager",
        department_id: departments.get("People & Culture"),
        branch_id: branchId,
        employment_type: "full_time",
        confirmation_status: "confirmed",
        join_date: JOIN_DATE,
        annual_leave_entitlement: 20,
      })
      .eq("id", employeeId)
      .eq("organization_id", organizationId),
    "employees (admin)",
  );
  const adminProfile = {
    number: "OWNER-001",
    fullName: "AU Demo",
    email: ADMIN_EMAIL,
    jobTitle: "People & Culture Manager",
    department: "People & Culture",
    basis: "full_time" as const,
    annualSalary: 120_000,
    taxFreeThreshold: true,
    studyLoan: false,
    fund: FUNDS.australianSuper,
    shifts: WEEKDAYS_9_TO_5,
  };
  await check(
    admin.from("employee_profiles").upsert(
      {
        employee_id: employeeId,
        organization_id: organizationId,
        ...auProfile(adminProfile, 0, new Map()),
      },
      { onConflict: "employee_id" },
    ),
    "employee_profiles (admin)",
  );
  await upsertCompensation(admin, organizationId, employeeId, adminProfile);
  return employeeId;
}

async function ensureEmployees(
  admin: SupabaseClient,
  organizationId: string,
  branchId: string,
  departments: Map<string, string>,
  managerId: string,
): Promise<Map<string, string>> {
  const packs = await awardPackIds(admin, organizationId);
  const ids = new Map<string, string>();
  for (const [offset, employee] of EMPLOYEES.entries()) {
    const values = {
      organization_id: organizationId,
      employee_number: employee.number,
      full_name: employee.fullName,
      email: employee.email,
      job_title: employee.jobTitle,
      department_id: departments.get(employee.department),
      branch_id: branchId,
      manager_employee_id: managerId,
      employment_type: employee.basis === "casual" ? "part_time" : employee.basis,
      confirmation_status: "confirmed",
      status: "active",
      join_date: employee.joinDate ?? JOIN_DATE,
      annual_leave_entitlement: employee.basis === "casual" ? 0 : 20,
    };
    const { data: existing, error } = await admin
      .from("employees")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("employee_number", employee.number)
      .maybeSingle();
    if (error) throw new Error(error.message);

    let employeeId = existing?.id as string | undefined;
    if (employeeId) {
      await check(
        admin.from("employees").update(values).eq("id", employeeId),
        `employees ${employee.number}`,
      );
    } else {
      const { data, error: insertError } = await admin
        .from("employees")
        .insert(values)
        .select("id")
        .single();
      if (insertError || !data)
        throw new Error(`employees ${employee.number}: ${insertError?.message}`);
      employeeId = data.id as string;
    }

    await check(
      admin.from("employee_profiles").upsert(
        {
          employee_id: employeeId,
          organization_id: organizationId,
          ...auProfile(employee, offset + 1, packs),
        },
        { onConflict: "employee_id" },
      ),
      `employee_profiles ${employee.number}`,
    );
    await upsertCompensation(admin, organizationId, employeeId, employee);
    ids.set(employee.number, employeeId);
  }
  console.log(`Employees ready: ${ids.size}`);
  return ids;
}

async function ensureEmployeeLogin(
  admin: SupabaseClient,
  organizationId: string,
  branchId: string,
  employeeId: string,
) {
  let userId = await findUserId(admin, EMPLOYEE_LOGIN_EMAIL);
  if (!userId) {
    const { data, error } = await admin.auth.admin.createUser({
      email: EMPLOYEE_LOGIN_EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: "Olivia Nguyen" },
    });
    if (error || !data.user) throw new Error(error?.message ?? "createUser");
    userId = data.user.id;
  }
  const { data: membership, error } = await admin
    .from("organization_memberships")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!membership) {
    await check(
      admin.from("organization_memberships").insert({
        organization_id: organizationId,
        user_id: userId,
        employee_id: employeeId,
        roles: ["employee"],
        branch_id: branchId,
      }),
      "organization_memberships (employee)",
    );
  }
}

/** Sydney is on daylight time (UTC+11) throughout December. */
function sydneyIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00+11:00`).toISOString();
}

function datesBetween(start: string, end: string): string[] {
  const dates: string[] = [];
  for (
    let day = new Date(`${start}T00:00:00Z`);
    day <= new Date(`${end}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
}

async function seedAttendance(
  admin: SupabaseClient,
  organizationId: string,
  employees: Array<{
    id: string;
    shifts: Shift[];
    extraShifts?: Array<{ date: string; start: string; end: string }>;
  }>,
) {
  const rows = [];
  for (const employee of employees) {
    for (const extra of employee.extraShifts ?? []) {
      rows.push({
        organization_id: organizationId,
        employee_id: employee.id,
        work_date: extra.date,
        session: 1,
        clock_in_at: sydneyIso(extra.date, extra.start),
        clock_out_at: sydneyIso(extra.date, extra.end),
        status: "present",
      });
    }
    for (const date of datesBetween("2026-12-01", "2026-12-24")) {
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
      const shift = employee.shifts.find((row) => row.weekday === weekday);
      if (!shift) continue;
      rows.push({
        organization_id: organizationId,
        employee_id: employee.id,
        work_date: date,
        session: 1,
        clock_in_at: sydneyIso(date, shift.start),
        clock_out_at: sydneyIso(date, shift.end),
        status: "present",
      });
    }
  }
  await check(
    admin
      .from("attendance_records")
      .upsert(rows, { onConflict: "organization_id,employee_id,work_date,session" }),
    "attendance_records",
  );
  console.log(`Attendance rows: ${rows.length}`);
}

async function typeIds(
  admin: SupabaseClient,
  table: "leave_types" | "claim_types",
  organizationId: string,
) {
  const { data, error } = await admin
    .from(table)
    .select("id, name")
    .eq("organization_id", organizationId);
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((row) => [row.name as string, row.id as string]));
}

/** Inserts the rows once; a later run finds them by their reason or description and skips. */
async function insertSeedRowsOnce(
  admin: SupabaseClient,
  table: "leave_requests" | "claims" | "overtime_requests",
  organizationId: string,
  rows: Array<Record<string, unknown>>,
) {
  const textColumn = table === "claims" ? "description" : "reason";
  const { count, error } = await admin
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .in(
      textColumn,
      rows.map((row) => String(row[textColumn])),
    );
  if (error) throw new Error(`${table}: ${error.message}`);
  if (count) return;
  await check(admin.from(table).insert(rows), table);
}

async function seedRequests(
  admin: SupabaseClient,
  organizationId: string,
  ids: Map<string, string>,
) {
  const leave = await typeIds(admin, "leave_types", organizationId);
  const claims = await typeIds(admin, "claim_types", organizationId);
  const employee = (number: string) => required(ids.get(number), number);
  const annual = required(leave.get("Annual leave"), "Annual leave type");
  const personal = required(leave.get("Personal/carer's leave"), "Personal leave type");

  await insertSeedRowsOnce(
    admin,
    "leave_requests",
    organizationId,
    [
      {
        employee_id: employee("AU-002"),
        leave_type_id: annual,
        start_date: "2026-12-14",
        end_date: "2026-12-15",
        days: 2,
        half_day: false,
        reason: "Family holiday (15.2 h)",
        status: "approved",
      },
      {
        employee_id: employee("AU-003"),
        leave_type_id: personal,
        start_date: "2026-12-09",
        end_date: "2026-12-09",
        days: 0.5,
        half_day: true,
        reason: "GP appointment (3.8 h)",
        status: "approved",
      },
      {
        employee_id: employee("AU-010"),
        leave_type_id: annual,
        start_date: "2027-01-04",
        end_date: "2027-01-08",
        days: 5,
        half_day: false,
        reason: "Summer break (38 h)",
        status: "pending",
      },
    ].map((row) => ({ organization_id: organizationId, ...row })),
  );

  await insertSeedRowsOnce(
    admin,
    "claims",
    organizationId,
    [
      {
        employee_id: employee("AU-001"),
        claim_type_id: required(claims.get("Transport"), "Transport"),
        amount: 64.5,
        receipt_date: "2026-12-08",
        description: "Opal card top-up for client visit",
        status: "approved",
      },
      {
        employee_id: employee("AU-002"),
        claim_type_id: required(claims.get("Meal"), "Meal"),
        amount: 48.9,
        receipt_date: "2026-12-10",
        description: "Working lunch with auditors",
        status: "approved",
      },
      {
        employee_id: employee("AU-010"),
        claim_type_id: required(claims.get("Other"), "Other"),
        amount: 129,
        receipt_date: "2026-12-16",
        description: "RSA refresher course",
        status: "pending",
      },
    ].map((row) => ({ organization_id: organizationId, ...row })),
  );

  await insertSeedRowsOnce(
    admin,
    "overtime_requests",
    organizationId,
    [
      {
        employee_id: employee("AU-009"),
        work_date: "2026-12-17",
        hours: 2,
        rate_type: "1.5",
        reason: "End-of-year campaign launch",
        status: "approved",
      },
      {
        employee_id: employee("AU-009"),
        work_date: "2026-12-22",
        hours: 1.5,
        rate_type: "1.5",
        reason: "Newsletter send",
        status: "pending",
      },
    ].map((row) => ({ organization_id: organizationId, ...row })),
  );
  await insertSeedRowsOnce(
    admin,
    "leave_requests",
    organizationId,
    [
      {
        employee_id: employee("AU-004"),
        leave_type_id: annual,
        start_date: "2026-12-29",
        end_date: "2026-12-31",
        days: 3,
        half_day: false,
        reason: "New Year break (22.8 h)",
        status: "approved",
      },
      {
        employee_id: employee("AU-005"),
        leave_type_id: personal,
        start_date: "2026-12-30",
        end_date: "2026-12-30",
        days: 1,
        half_day: false,
        reason: "Sick day (6 h)",
        status: "approved",
      },
    ].map((row) => ({ organization_id: organizationId, ...row })),
  );
  await linkPendingApprovals(admin, organizationId);
  console.log("Leave, claims and overtime seeded");
}

type PendingSource = {
  table: "leave_requests" | "claims" | "overtime_requests";
  requestType: "leave" | "claim" | "overtime";
  select: string;
  payload: (row: Record<string, unknown>) => Record<string, unknown>;
};

const PENDING_SOURCES: PendingSource[] = [
  {
    table: "leave_requests",
    requestType: "leave",
    select: "id, employee_id, start_date, end_date, days, reason, leave_types(name)",
    payload: (row) => ({
      leaveTypeName: (row.leave_types as { name?: string } | null)?.name ?? "Leave",
      startDate: row.start_date,
      endDate: row.end_date,
      days: row.days,
      reason: row.reason ?? null,
    }),
  },
  {
    table: "claims",
    requestType: "claim",
    select: "id, employee_id, amount, receipt_date, claim_types(name)",
    payload: (row) => ({
      claimTypeName: (row.claim_types as { name?: string } | null)?.name ?? "Claim",
      amount: Number(row.amount).toFixed(2),
      receiptDate: row.receipt_date,
      isMileage: false,
    }),
  },
  {
    table: "overtime_requests",
    requestType: "overtime",
    select: "id, employee_id, work_date, hours, rate_type, reason",
    payload: (row) => ({
      workDate: row.work_date,
      hours: Number(row.hours),
      rateType: row.rate_type,
      reason: row.reason ?? null,
    }),
  },
];

/** The HR dashboard counts approval records, so seeded pending requests need one like the app creates. */
async function linkPendingApprovals(admin: SupabaseClient, organizationId: string) {
  for (const source of PENDING_SOURCES) {
    const { data: rows, error } = await admin
      .from(source.table)
      .select(source.select)
      .eq("organization_id", organizationId)
      .eq("status", "pending")
      .is("approval_request_id", null);
    if (error) throw new Error(`${source.table}: ${error.message}`);
    for (const row of (rows ?? []) as unknown as Record<string, unknown>[]) {
      const employeeId = row.employee_id as string;
      const { data: requester, error: requesterError } = await admin
        .from("employees")
        .select("manager_employee_id")
        .eq("id", employeeId)
        .eq("organization_id", organizationId)
        .single();
      if (requesterError) throw new Error(`employees: ${requesterError.message}`);
      const { data: request, error: requestError } = await admin
        .from("approval_requests")
        .insert({
          organization_id: organizationId,
          request_type: source.requestType,
          requester_employee_id: employeeId,
          status: "pending",
          payload: { ...source.payload(row), sourceTable: source.table, sourceId: row.id },
          submitted_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (requestError || !request)
        throw new Error(`approval_requests: ${requestError?.message ?? "not created"}`);
      await check(
        admin.from("approval_steps").insert({
          approval_request_id: request.id,
          organization_id: organizationId,
          step_order: 1,
          step_label: "Line Manager",
          approver_employee_id: requester.manager_employee_id,
          status: "pending",
          timeout_days: 3,
          due_date: new Date(Date.now() + 3 * 86_400_000).toISOString(),
          escalation_action: "escalate_to_manager_of_manager",
        }),
        "approval_steps",
      );
      await check(
        admin
          .from(source.table)
          .update({ approval_request_id: request.id })
          .eq("id", row.id as string)
          .eq("organization_id", organizationId),
        source.table,
      );
    }
  }
}

async function main() {
  const url = required(process.env.NEXT_PUBLIC_SUPABASE_URL, "NEXT_PUBLIC_SUPABASE_URL");
  const key = required(process.env.SUPABASE_SERVICE_ROLE_KEY, "SUPABASE_SERVICE_ROLE_KEY");
  const admin = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const organizationId = await ensureOrganization(admin);
  if (PROTECTED_ORGANIZATION_IDS.has(organizationId))
    throw new Error("Refusing to seed a protected organization.");

  const branchId = await switchToAustralia(admin, organizationId);
  const departments = await ensureDepartments(admin, organizationId, branchId);
  const managerId = await ensureAdminEmployee(admin, organizationId, branchId, departments);
  const ids = await ensureEmployees(admin, organizationId, branchId, departments, managerId);
  await ensureEmployeeLogin(admin, organizationId, branchId, required(ids.get("AU-001"), "AU-001"));

  await seedAttendance(admin, organizationId, [
    { id: managerId, shifts: WEEKDAYS_9_TO_5 },
    ...EMPLOYEES.map((employee) => ({
      id: required(ids.get(employee.number), employee.number),
      shifts: employee.shifts,
      extraShifts: employee.extraShifts,
    })),
  ]);
  await seedRequests(admin, organizationId, ids);

  console.log(
    JSON.stringify({ organizationId, admin: ADMIN_EMAIL, employee: EMPLOYEE_LOGIN_EMAIL }, null, 2),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
