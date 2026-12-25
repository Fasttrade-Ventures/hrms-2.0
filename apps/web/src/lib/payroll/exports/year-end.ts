import { buildSimplePdf } from "@/lib/files/simple-pdf";
import { sumTp1ReliefClaims, type Tp1ClaimMap } from "@hrms/domain";

import { buildTp1InputFromEmployeeData } from "@/lib/payroll/tp1-profile";

import { storePayrollExport } from "./store";
import { lhdnNumber } from "./statutory";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { assertMalaysianOrganization } from "./country-guard";

/** EA (C.P.8A) Part B groupings by component code; other taxable earnings fall into B1(a). */
const EA_FEES_COMMISSION_BONUS = new Set(["BONUS", "COMMISSION", "DIRECTOR_FEE", "INCENTIVE"]);
const EA_GRATUITY = new Set(["GRATUITY"]);
const EA_COMPENSATION = new Set(["COMPENSATION", "TERMINATION_BENEFIT", "EX_GRATIA"]);
const EA_ARREARS_PRIOR_YEAR = new Set(["ARREARS_PRIOR_YEAR"]);
const NOT_REMUNERATION = new Set(["CLAIM_REIMB"]);

export type AnnualComponentRow = {
  code: string;
  componentType: string;
  isPcb: boolean;
  amount: number;
};

export type AnnualItemRow = {
  epfEmployee: number;
  socsoEmployee: number;
  eisEmployee: number;
  pcb: number;
  components: AnnualComponentRow[];
};

export type AnnualIncome = {
  salary: number;
  feesCommissionBonus: number;
  allowances: number;
  gratuity: number;
  arrearsPriorYears: number;
  compensation: number;
  totalRemuneration: number;
  taxExempt: number;
  epfEmployee: number;
  socsoEmployee: number;
  eisEmployee: number;
  mtd: number;
  cp38: number;
  zakatSalary: number;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Sums locked payrun items for one employee into the EA / CP8D income heads. */
export function aggregateAnnualIncome(items: AnnualItemRow[]): AnnualIncome {
  const out: AnnualIncome = {
    salary: 0,
    feesCommissionBonus: 0,
    allowances: 0,
    gratuity: 0,
    arrearsPriorYears: 0,
    compensation: 0,
    totalRemuneration: 0,
    taxExempt: 0,
    epfEmployee: 0,
    socsoEmployee: 0,
    eisEmployee: 0,
    mtd: 0,
    cp38: 0,
    zakatSalary: 0,
  };
  for (const item of items) {
    out.epfEmployee += item.epfEmployee;
    out.socsoEmployee += item.socsoEmployee;
    out.eisEmployee += item.eisEmployee;
    out.mtd += item.pcb;
    for (const row of item.components) {
      if (row.code === "DED_ZAKAT") out.zakatSalary += row.amount;
      if (row.code === "DED_CP38") out.cp38 += row.amount;
      if (NOT_REMUNERATION.has(row.code)) continue;
      const signed =
        row.componentType === "earning" ? row.amount : row.code === "DED_UNPAID_LEAVE" ? -Math.abs(row.amount) : 0;
      if (signed === 0) continue;
      if (!row.isPcb) {
        out.taxExempt += signed;
        continue;
      }
      if (EA_FEES_COMMISSION_BONUS.has(row.code)) out.feesCommissionBonus += signed;
      else if (EA_GRATUITY.has(row.code)) out.gratuity += signed;
      else if (EA_COMPENSATION.has(row.code)) out.compensation += signed;
      else if (EA_ARREARS_PRIOR_YEAR.has(row.code)) out.arrearsPriorYears += signed;
      else if (row.code.startsWith("ALLOW_") || row.code === "CLAIM_TAXABLE") out.allowances += signed;
      else out.salary += signed;
    }
  }
  for (const key of Object.keys(out) as Array<keyof AnnualIncome>) out[key] = round2(out[key]);
  out.totalRemuneration = round2(
    out.salary + out.feesCommissionBonus + out.allowances + out.gratuity + out.arrearsPriorYears + out.compensation,
  );
  return out;
}

/** Folds manually entered opening YTD balances (pre go-live months) into the annual totals. */
export function applyOpeningBalance(
  income: AnnualIncome,
  ytd: { gross: number; epf: number; socso: number; eis: number; pcb: number; zakat: number } | null,
): AnnualIncome {
  if (!ytd) return income;
  const extraGross = round2(Math.max(0, ytd.gross - income.totalRemuneration));
  return {
    ...income,
    salary: round2(income.salary + extraGross),
    totalRemuneration: round2(income.totalRemuneration + extraGross),
    epfEmployee: Math.max(income.epfEmployee, ytd.epf),
    socsoEmployee: Math.max(income.socsoEmployee, ytd.socso),
    eisEmployee: Math.max(income.eisEmployee, ytd.eis),
    mtd: Math.max(income.mtd, ytd.pcb),
    zakatSalary: Math.max(income.zakatSalary, ytd.zakat),
  };
}

export type YearEndEmployee = {
  employeeId: string;
  employeeNumber: string;
  employeeName: string;
  jobTitle: string;
  icNumber: string;
  passportNumber: string;
  taxNumber: string;
  epfNumber: string;
  socsoNumber: string;
  citizenship: "citizen" | "pr" | "foreign" | null;
  joinDate: string | null;
  lastWorkingDate: string | null;
  contractEndDate: string | null;
  dateOfBirth: string | null;
  employmentType: string | null;
  pcbCategory: 1 | 2 | 3;
  childCount: number;
  childRelief: number;
  tp1Reliefs: number;
  tp1Zakat: number;
  bikAmount: number;
  livingAccommodation: number;
  esosBenefit: number;
  taxBorneByEmployer: number;
  income: AnnualIncome;
};

function digits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

function hasMyKad(row: Pick<YearEndEmployee, "icNumber" | "citizenship">): boolean {
  return digits(row.icNumber).length === 12 && row.citizenship !== "foreign";
}

function ddmmyyyy(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}-${m}-${y}`;
}

const CP8D_EMPLOYEE_STATUS: Record<string, number> = {
  full_time: 2,
  contract: 3,
  part_time: 4,
  intern: 5,
};

/**
 * CP8D field 6 (C.P.8D Pin. 2025): termination date if the employee left in the year;
 * otherwise the retirement or contract end date from the employment contract or written law.
 * The 60th birthday is only a fallback when HR has not recorded a contract/retirement date.
 * https://www.hasil.gov.my/wp-content/uploads/c.p.8d_information_layout_2.pdf
 */
export function cp8dEndDate(
  row: Pick<YearEndEmployee, "lastWorkingDate" | "dateOfBirth"> & { contractEndDate?: string | null },
  year: number,
): string {
  if (row.lastWorkingDate && Number(row.lastWorkingDate.slice(0, 4)) <= year) return ddmmyyyy(row.lastWorkingDate);
  if (row.contractEndDate) return ddmmyyyy(row.contractEndDate);
  if (row.dateOfBirth) {
    const retirementYear = Number(row.dateOfBirth.slice(0, 4)) + 60;
    return ddmmyyyy(`${retirementYear}${row.dateOfBirth.slice(4, 10)}`);
  }
  return "";
}

const whole = (value: number) => (value > 0 ? String(Math.trunc(value)) : "");
const sen = (value: number) => (value > 0 ? value.toFixed(2) : "");

/**
 * LHDN C.P.8D information layout (Pin. 2025, Part A): 22 fields separated by "|",
 * uploaded through e-Data Praisi / e-CP8D as P<E no>_<year>.txt.
 */
export function buildCp8dTxt(
  rows: YearEndEmployee[],
  input: { employerNumber: string; calendarYear: number },
): { fileName: string; content: string } {
  const lines = rows.map((row) => {
    const identification = hasMyKad(row)
      ? digits(row.icNumber)
      : (row.passportNumber || row.icNumber).replace(/[\s-]/g, "").slice(0, 12) || "000000000000";
    const tin = digits(row.taxNumber);
    return [
      row.employeeName.replace(/\|/g, " ").trim().slice(0, 60),
      tin ? tin.padStart(11, "0").slice(-11) : "",
      identification,
      String(row.pcbCategory),
      String(CP8D_EMPLOYEE_STATUS[row.employmentType ?? ""] ?? 6),
      cp8dEndDate(row, input.calendarYear),
      "2",
      row.childCount > 0 ? String(row.childCount) : "",
      whole(row.childRelief),
      String(Math.trunc(row.income.totalRemuneration)),
      whole(row.bikAmount),
      whole(row.livingAccommodation),
      whole(row.esosBenefit),
      whole(row.income.taxExempt),
      whole(row.tp1Reliefs),
      sen(row.tp1Zakat),
      String(Math.trunc(row.income.epfEmployee)),
      sen(row.income.zakatSalary),
      row.income.mtd.toFixed(2),
      sen(row.income.cp38),
      sen(row.taxBorneByEmployer),
      String(Math.trunc(row.income.socsoEmployee + row.income.eisEmployee)),
    ].join("|");
  });
  return {
    fileName: `P${lhdnNumber(input.employerNumber, 10)}_${input.calendarYear}.txt`,
    content: lines.join("\r\n"),
  };
}

const rm = (value: number) => value.toFixed(2).padStart(12, " ");

/** Form EA (C.P.8A) statement of remuneration, following the LHDN section layout. */
export function buildEaPdfLines(input: {
  employerName: string;
  employerNumber: string;
  calendarYear: number;
  employee: YearEndEmployee;
}): Uint8Array {
  const e = input.employee;
  const i = e.income;
  const startedInYear = e.joinDate && Number(e.joinDate.slice(0, 4)) === input.calendarYear ? e.joinDate : null;
  const endedInYear =
    e.lastWorkingDate && Number(e.lastWorkingDate.slice(0, 4)) === input.calendarYear ? e.lastWorkingDate : null;
  return buildSimplePdf([
    "(C.P.8A - Pin. 2023)                                   BORANG EA",
    `STATEMENT OF REMUNERATION FROM EMPLOYMENT FOR THE YEAR ENDED 31 DECEMBER ${input.calendarYear}`,
    `Employer's No. E: ${input.employerNumber || "-"}     Employee's TIN: ${e.taxNumber || "-"}`,
    "A  PARTICULARS OF EMPLOYEE",
    `   1. Full name: ${e.employeeName}`,
    `   2. Job designation: ${e.jobTitle || "-"}      3. Staff / payroll no.: ${e.employeeNumber}`,
    `   4. New IC no.: ${hasMyKad(e) ? e.icNumber : "-"}      5. Passport no.: ${hasMyKad(e) ? "-" : e.passportNumber || "-"}`,
    `   6. EPF no.: ${e.epfNumber || "-"}      7. SOCSO no.: ${e.socsoNumber || "-"}`,
    `   8. Number of children qualified for tax relief: ${e.childCount}`,
    `   9. Date commenced (if in ${input.calendarYear}): ${startedInYear ?? "-"}   Date ceased: ${endedInYear ?? "-"}`,
    "B  EMPLOYMENT INCOME, BENEFITS AND LIVING ACCOMMODATION                          RM",
    `   1(a) Gross salary, wages or leave pay (including overtime pay)        ${rm(i.salary)}`,
    `   1(b) Fees (including director fees), commission or bonus              ${rm(i.feesCommissionBonus)}`,
    `   1(c) Gross tips, perquisites, awards / rewards or other allowances    ${rm(i.allowances)}`,
    `   1(d) Income tax borne by the employer in respect of the employee      ${rm(e.taxBorneByEmployer)}`,
    `   1(e) Employee Share Option Scheme (ESOS) benefit                      ${rm(e.esosBenefit)}`,
    `   1(f) Gratuity                                                         ${rm(i.gratuity)}`,
    `   2    Arrears and others for preceding years paid in current year      ${rm(i.arrearsPriorYears)}`,
    `   3    Benefits in kind                                                 ${rm(e.bikAmount)}`,
    `   4    Value of living accommodation provided                           ${rm(e.livingAccommodation)}`,
    `   5    Refund from unapproved Provident / Pension Fund                  ${rm(0)}`,
    `   6    Compensation for loss of employment                              ${rm(i.compensation)}`,
    `        TOTAL                                                            ${rm(i.totalRemuneration)}`,
    "C  PENSION AND OTHERS",
    `   1. Pension ${rm(0)}     2. Annuities or other periodical payments ${rm(0)}`,
    "D  TOTAL DEDUCTIONS",
    `   1. Monthly tax deductions (MTD) remitted to LHDNM                     ${rm(i.mtd)}`,
    `   2. CP38 deductions                                                    ${rm(i.cp38)}`,
    `   3. Zakat paid via salary deduction                                    ${rm(i.zakatSalary)}`,
    `   4. Total claim for relief by employee via Form TP1                    ${rm(e.tp1Reliefs)}`,
    `   5. Zakat other than via salary deduction claimed via Form TP1         ${rm(e.tp1Zakat)}`,
    `   6. Total qualifying child relief allowed                              ${rm(e.childRelief)}`,
    "E  CONTRIBUTIONS PAID BY EMPLOYEE TO APPROVED PROVIDENT / PENSION FUND AND SOCSO",
    `   1. KWSP - compulsory contribution (employee's share)                  ${rm(i.epfEmployee)}`,
    `   2. PERKESO - SOCSO + EIS compulsory contribution (employee's share)   ${rm(i.socsoEmployee + i.eisEmployee)}`,
    "F  TOTAL TAX EXEMPT ALLOWANCES / PERQUISITES / GIFTS / BENEFITS",
    `                                                                         ${rm(i.taxExempt)}`,
    "",
    `Employer: ${input.employerName}`,
    "This statement must be given to the employee on or before 28 February of the following year.",
  ]);
}

type LoadedComponent = {
  amount: number | string | null;
  payroll_components:
    | { code: string; component_type: string; is_pcb: boolean }
    | Array<{ code: string; component_type: string; is_pcb: boolean }>
    | null;
};

type LoadedItem = {
  employee_id: string;
  epf_employee: number | string;
  socso_employee: number | string;
  eis_employee: number | string;
  pcb: number | string;
  payroll_item_components: LoadedComponent[] | null;
};

function one<T>(value: T | T[] | null | undefined): T | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

async function loadYearEndEmployees(
  calendarYear: number,
  options: { employeeId?: string; branchId?: string | null },
): Promise<YearEndEmployee[]> {
  const { createClient } = await import("@/lib/supabase/server");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();

  let itemQuery = supabase
    .from("payroll_payrun_items")
    .select(
      `employee_id, epf_employee, socso_employee, eis_employee, pcb,
       payroll_payruns!inner(status, period_year),
       payroll_item_components(amount, payroll_components(code, component_type, is_pcb))`,
    )
    .eq("organization_id", organizationId)
    .eq("payroll_payruns.status", "locked")
    .eq("payroll_payruns.period_year", calendarYear);
  if (options.employeeId) itemQuery = itemQuery.eq("employee_id", options.employeeId);
  const { data: items, error: itemError } = await itemQuery;
  if (itemError) throw new Error(itemError.message);

  let ytdQuery = supabase
    .from("payroll_ytd_balances")
    .select("employee_id, opening_balance, ytd_gross, ytd_epf_employee, ytd_socso_employee, ytd_eis_employee, ytd_pcb, ytd_zakat")
    .eq("organization_id", organizationId)
    .eq("calendar_year", calendarYear);
  if (options.employeeId) ytdQuery = ytdQuery.eq("employee_id", options.employeeId);
  const { data: ytdRows } = await ytdQuery;

  const itemsByEmployee = new Map<string, AnnualItemRow[]>();
  for (const item of (items ?? []) as unknown as LoadedItem[]) {
    const list = itemsByEmployee.get(item.employee_id) ?? [];
    list.push({
      epfEmployee: Number(item.epf_employee),
      socsoEmployee: Number(item.socso_employee),
      eisEmployee: Number(item.eis_employee),
      pcb: Number(item.pcb),
      components: (item.payroll_item_components ?? []).flatMap((row) => {
        const component = one(row.payroll_components);
        return component
          ? [{ code: component.code, componentType: component.component_type, isPcb: component.is_pcb, amount: Number(row.amount ?? 0) }]
          : [];
      }),
    });
    itemsByEmployee.set(item.employee_id, list);
  }
  const openingYtd = new Map(
    (ytdRows ?? [])
      .filter((row) => row.opening_balance)
      .map((row) => [
        row.employee_id,
        {
          gross: Number(row.ytd_gross),
          epf: Number(row.ytd_epf_employee),
          socso: Number(row.ytd_socso_employee),
          eis: Number(row.ytd_eis_employee),
          pcb: Number(row.ytd_pcb),
          zakat: Number(row.ytd_zakat ?? 0),
        },
      ]),
  );

  const employeeIds = [...new Set([...itemsByEmployee.keys(), ...openingYtd.keys()])];
  if (employeeIds.length === 0) return [];

  let employeeQuery = supabase
    .from("employees")
    .select(
      `id, employee_number, full_name, job_title, branch_id, join_date, last_working_date, contract_end_date, employment_type,
       employee_profiles(ic_number, passport_number, tax_number, epf_number, socso_number, citizenship, date_of_birth, marital_status, is_disabled),
       employee_tax_profiles(marital_status, spouse_working, spouse_disabled, zakat_annual, zakat_monthly, tp1_payload, bik_amount, living_accommodation, esos_benefit, tax_borne_by_employer),
       employee_dependents(dependent_type, is_disabled, in_higher_education)`,
    )
    .eq("organization_id", organizationId)
    .in("id", employeeIds);
  if (options.branchId) employeeQuery = employeeQuery.eq("branch_id", options.branchId);
  const { data: employees, error: employeeError } = await employeeQuery;
  if (employeeError) throw new Error(employeeError.message);

  return (employees ?? []).map((employee) => {
    const profile = one(employee.employee_profiles as never) as Record<string, unknown> | null;
    const taxProfile = one(employee.employee_tax_profiles as never) as Record<string, unknown> | null;
    const tp1 = buildTp1InputFromEmployeeData({
      taxProfile: taxProfile as never,
      profile: profile as never,
      dependents: (employee.employee_dependents ?? []) as never,
    });
    const income = applyOpeningBalance(
      aggregateAnnualIncome(itemsByEmployee.get(employee.id) ?? []),
      openingYtd.get(employee.id) ?? null,
    );
    return {
      employeeId: employee.id,
      employeeNumber: employee.employee_number ?? "",
      employeeName: employee.full_name ?? "Employee",
      jobTitle: employee.job_title ?? "",
      icNumber: String(profile?.ic_number ?? ""),
      passportNumber: String(profile?.passport_number ?? ""),
      taxNumber: String(profile?.tax_number ?? ""),
      epfNumber: String(profile?.epf_number ?? ""),
      socsoNumber: String(profile?.socso_number ?? ""),
      citizenship: (profile?.citizenship as YearEndEmployee["citizenship"]) ?? null,
      joinDate: employee.join_date ?? null,
      lastWorkingDate: employee.last_working_date ?? null,
      contractEndDate: (employee as { contract_end_date?: string | null }).contract_end_date ?? null,
      dateOfBirth: (profile?.date_of_birth as string | null) ?? null,
      employmentType: employee.employment_type ?? null,
      pcbCategory: tp1.pcbCategory,
      childCount: tp1.childCount,
      childRelief: Number(tp1.tp1.children),
      tp1Reliefs: sumTp1ReliefClaims((taxProfile?.tp1_payload ?? {}) as Tp1ClaimMap, `${calendarYear}-12-31`),
      tp1Zakat: Number(taxProfile?.zakat_annual ?? 0),
      bikAmount: Number(taxProfile?.bik_amount ?? 0),
      livingAccommodation: Number(taxProfile?.living_accommodation ?? 0),
      esosBenefit: Number(taxProfile?.esos_benefit ?? 0),
      taxBorneByEmployer: Number(taxProfile?.tax_borne_by_employer ?? 0),
      income,
    };
  });
}

async function resolveEmployerIdentity(branchId: string | null | undefined) {
  const { createClient } = await import("@/lib/supabase/server");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();
  const { data: org } = await supabase.from("organizations").select("name").eq("id", organizationId).maybeSingle();
  let branchQuery = supabase
    .from("branches")
    .select("lhdn_employer_number")
    .eq("organization_id", organizationId)
    .not("lhdn_employer_number", "is", null)
    .limit(1);
  if (branchId) branchQuery = branchQuery.eq("id", branchId);
  const { data: branches } = await branchQuery;
  return {
    employerName: org?.name ?? "Employer",
    employerNumber: branches?.[0]?.lhdn_employer_number ?? process.env.DEFAULT_LHDN_EMPLOYER_NUMBER ?? "",
  };
}

export async function generateEaPdfForEmployee(
  employeeId: string,
  calendarYear: number,
  actorUserId: string,
): Promise<{ exportId: string; downloadPath: string; fileName: string }> {
  await assertMalaysianOrganization();
  const [employee] = await loadYearEndEmployees(calendarYear, { employeeId });
  if (!employee) {
    throw new Error(`No locked payruns or opening balances for ${calendarYear}.`);
  }
  return storeEaPdf(employee, calendarYear, actorUserId, await resolveEmployerIdentity(null));
}

async function storeEaPdf(
  employee: YearEndEmployee,
  calendarYear: number,
  actorUserId: string,
  employer: { employerName: string; employerNumber: string },
) {
  return storePayrollExport({
    payrunId: null,
    branchId: null,
    exportType: "ea_pdf",
    fileName: `ea-${calendarYear}-${employee.employeeNumber || employee.employeeId.slice(0, 8)}.pdf`,
    contentType: "application/pdf",
    body: buildEaPdfLines({ ...employer, calendarYear, employee }),
    generatedBy: actorUserId,
  });
}

export async function generateEaPdfBulk(
  calendarYear: number,
  actorUserId: string,
  branchId?: string | null,
) {
  await assertMalaysianOrganization();
  const employees = await loadYearEndEmployees(calendarYear, { branchId });
  if (employees.length === 0) {
    throw new Error(
      `No locked payruns for ${calendarYear}. Lock payruns to populate YTD, or enter opening balances.`,
    );
  }
  const employer = await resolveEmployerIdentity(branchId);

  const manifestLines = ["Employee Number,Name,Download Path"];
  for (const employee of employees) {
    const result = await storeEaPdf(employee, calendarYear, actorUserId, employer);
    manifestLines.push(
      [employee.employeeNumber, `"${employee.employeeName.replace(/"/g, '""')}"`, result.downloadPath].join(","),
    );
  }

  return storePayrollExport({
    payrunId: null,
    branchId: branchId ?? null,
    exportType: "ea_bulk_manifest",
    fileName: `ea-manifest-${calendarYear}-${branchId ?? "org"}.csv`,
    contentType: "text/csv",
    body: new TextEncoder().encode(manifestLines.join("\n")),
    generatedBy: actorUserId,
  });
}

export async function generateCp8dExport(
  calendarYear: number,
  actorUserId: string,
  branchId?: string | null,
) {
  await assertMalaysianOrganization();
  const employees = await loadYearEndEmployees(calendarYear, { branchId });
  if (employees.length === 0) {
    throw new Error(
      `No locked payruns for ${calendarYear}. Lock payruns to populate YTD, or enter opening balances.`,
    );
  }
  const employer = await resolveEmployerIdentity(branchId);
  if (!digits(employer.employerNumber)) {
    throw new Error("Set the LHDN employer number (E number) on a branch before generating CP8D.");
  }
  const file = buildCp8dTxt(employees, { employerNumber: employer.employerNumber, calendarYear });

  return storePayrollExport({
    payrunId: null,
    branchId: branchId ?? null,
    exportType: "cp8d",
    fileName: file.fileName,
    contentType: "text/plain",
    body: new TextEncoder().encode(file.content),
    generatedBy: actorUserId,
  });
}

/** Borang E (employer return) summary figures, filed on e-Filing together with the CP8D file. */
export function buildBorangESummary(rows: YearEndEmployee[], calendarYear: number) {
  const total = (pick: (row: YearEndEmployee) => number) => round2(rows.reduce((sum, row) => sum + pick(row), 0));
  return {
    calendarYear,
    employeeCount: rows.length,
    employeesSubjectToMtd: rows.filter((row) => row.income.mtd > 0).length,
    employeesCeased: rows.filter(
      (row) => row.lastWorkingDate && Number(row.lastWorkingDate.slice(0, 4)) === calendarYear,
    ).length,
    employeesCommenced: rows.filter((row) => row.joinDate && Number(row.joinDate.slice(0, 4)) === calendarYear)
      .length,
    totalRemuneration: total((row) => row.income.totalRemuneration),
    totalMtd: total((row) => row.income.mtd),
    totalCp38: total((row) => row.income.cp38),
    totalZakat: total((row) => row.income.zakatSalary),
    totalEpf: total((row) => row.income.epfEmployee),
  };
}

export async function generateBorangESummary(
  calendarYear: number,
  actorUserId: string,
  branchId?: string | null,
) {
  await assertMalaysianOrganization();
  const employees = await loadYearEndEmployees(calendarYear, { branchId });
  if (employees.length === 0) throw new Error(`No locked payruns for ${calendarYear}.`);
  const employer = await resolveEmployerIdentity(branchId);
  const s = buildBorangESummary(employees, calendarYear);
  const pdf = buildSimplePdf([
    `BORANG E ${calendarYear} - EMPLOYER RETURN SUMMARY (for e-Filing, due 31 March ${calendarYear + 1})`,
    `Employer: ${employer.employerName}     No. E: ${employer.employerNumber || "-"}`,
    "",
    `Number of employees in ${calendarYear}:                     ${s.employeeCount}`,
    `Employees subject to MTD:                             ${s.employeesSubjectToMtd}`,
    `New employees (commenced in ${calendarYear}):               ${s.employeesCommenced}`,
    `Employees who ceased in ${calendarYear}:                    ${s.employeesCeased}`,
    "",
    `Total remuneration (CP8D field 10):           RM ${s.totalRemuneration.toFixed(2)}`,
    `Total MTD remitted:                           RM ${s.totalMtd.toFixed(2)}`,
    `Total CP38:                                   RM ${s.totalCp38.toFixed(2)}`,
    `Total zakat via salary:                       RM ${s.totalZakat.toFixed(2)}`,
    `Total EPF (employee share):                   RM ${s.totalEpf.toFixed(2)}`,
    "",
    "Upload the CP8D file (P<E no>_<year>.txt) via e-Data Praisi / e-CP8D before filing Borang E.",
    "Form EA must be given to every employee by 28 February.",
  ]);
  return storePayrollExport({
    payrunId: null,
    branchId: branchId ?? null,
    exportType: "borang_e_summary",
    fileName: `borang-e-summary-${calendarYear}-${branchId ?? "org"}.pdf`,
    contentType: "application/pdf",
    body: pdf,
    generatedBy: actorUserId,
  });
}

const PCB2_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** LHDN PCB 2(II) statement of MTD/CP38 deducted, required for payroll-software verification. */
export async function generatePcb2Pdf(employeeId: string, calendarYear: number, actorUserId: string) {
  await assertMalaysianOrganization();
  const { createClient } = await import("@/lib/supabase/server");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();
  const { data: employee } = await supabase
    .from("employees")
    .select("id, employee_number, full_name, employee_profiles(ic_number, passport_number, tax_number)")
    .eq("organization_id", organizationId)
    .eq("id", employeeId)
    .maybeSingle();
  if (!employee) throw new Error("Employee not found.");
  const profile = Array.isArray(employee.employee_profiles)
    ? employee.employee_profiles[0]
    : employee.employee_profiles;

  const { data: items, error } = await supabase
    .from("payroll_payrun_items")
    .select("pcb, payroll_payruns!inner(status, period_year, period_month)")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .eq("payroll_payruns.status", "locked")
    .eq("payroll_payruns.period_year", calendarYear);
  if (error) throw new Error(error.message);

  const byMonth = new Map<number, number>();
  for (const item of items ?? []) {
    const payrun = Array.isArray(item.payroll_payruns) ? item.payroll_payruns[0] : item.payroll_payruns;
    const month = Number((payrun as { period_month?: number } | null)?.period_month ?? 0);
    if (month >= 1 && month <= 12) byMonth.set(month, (byMonth.get(month) ?? 0) + Number(item.pcb ?? 0));
  }

  const employer = await resolveEmployerIdentity(null);
  const total = [...byMonth.values()].reduce((sum, value) => sum + value, 0);
  const lines = [
    `PCB 2(II)  STATEMENT OF TAX DEDUCTION  ${calendarYear}`,
    `Employer: ${employer.employerName}     No. E: ${employer.employerNumber || "-"}`,
    `Employee: ${employee.full_name}     Staff no.: ${employee.employee_number ?? "-"}`,
    `IC / passport: ${profile?.ic_number || profile?.passport_number || "-"}     Tax no.: ${profile?.tax_number || "-"}`,
    "",
    "Month                 PCB (RM)        CP38 (RM)",
    ...PCB2_MONTHS.map((name, index) => {
      const pcb = byMonth.get(index + 1) ?? 0;
      return `${name.padEnd(20)} ${pcb.toFixed(2).padStart(10)}     0.00`;
    }),
    "",
    `Total PCB: RM ${total.toFixed(2)}`,
    "Generated from locked payruns. Receipt numbers are recorded when the employer remits CP39.",
  ];

  return storePayrollExport({
    payrunId: null,
    branchId: null,
    exportType: "pcb2_pdf",
    fileName: `pcb2-${calendarYear}-${employee.employee_number || employeeId.slice(0, 8)}.pdf`,
    contentType: "application/pdf",
    body: buildSimplePdf(lines),
    generatedBy: actorUserId,
  });
}
