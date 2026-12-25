import type { StatutoryExportRow } from "./store";

function padRight(value: string, length: number): string {
  return value.length >= length ? value.slice(0, length) : value.padEnd(length, " ");
}

function padLeft(value: string, length: number, char = "0"): string {
  return value.length >= length ? value.slice(-length) : value.padStart(length, char);
}

function toPerkesoMonth(month: string): string {
  if (/^\d{6}$/.test(month)) return month;
  const [year, mon] = month.split("-");
  if (!year || !mon) return month;
  return `${mon}${year}`;
}

function cents(value: number, length: number): string {
  return padLeft(String(Math.round(value * 100)), length);
}

function digitsOnly(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

function hasMyKad(row: StatutoryExportRow): boolean {
  return digitsOnly(row.icNumber).length === 12 && row.citizenship !== "foreign";
}

type ItemComponent = { amount: number | string | null; payroll_components: { code: string } | { code: string }[] | null };

function componentTotal(components: ItemComponent[] | null | undefined, code: string): number {
  let total = 0;
  for (const row of components ?? []) {
    const component = Array.isArray(row.payroll_components) ? row.payroll_components[0] : row.payroll_components;
    if (component?.code === code) total += Number(row.amount ?? 0);
  }
  return Math.round(total * 100) / 100;
}

export function mapStatutoryRows(
  items: Awaited<ReturnType<typeof import("./store").loadPayrunBranchItems>>,
): StatutoryExportRow[] {
  return items.map((item) => {
    const employee = Array.isArray(item.employees) ? item.employees[0] : item.employees;
    const profile = Array.isArray(employee?.employee_profiles)
      ? employee?.employee_profiles[0]
      : employee?.employee_profiles;
    const components = (item as { payroll_item_components?: ItemComponent[] }).payroll_item_components;
    return {
      employeeName: employee?.full_name ?? "Employee",
      icNumber: profile?.ic_number ?? "",
      employeeNumber: employee?.employee_number ?? "",
      epfNumber: profile?.epf_number ?? "",
      socsoNumber: profile?.socso_number ?? "",
      sswNumber: (profile as { ssw_number?: string | null } | null)?.ssw_number ?? "",
      taxNumber: profile?.tax_number ?? "",
      citizenship: (profile as { citizenship?: StatutoryExportRow["citizenship"] } | null)?.citizenship ?? null,
      passportNumber: (profile as { passport_number?: string | null } | null)?.passport_number ?? "",
      passportCountry: (profile as { passport_country?: string | null } | null)?.passport_country ?? "",
      grossPay: Number(item.gross_pay),
      epfEmployee: Number(item.epf_employee),
      epfEmployer: Number(item.epf_employer),
      socsoEmployee: Number(item.socso_employee),
      socsoEmployer: Number(item.socso_employer),
      eisEmployee: Number(item.eis_employee),
      eisEmployer: Number(item.eis_employer),
      lindungEmployee: Number((item as { lindung_employee?: number | string | null }).lindung_employee ?? 0),
      pcb: Number(item.pcb),
      cp38: componentTotal(components, "DED_CP38"),
      hrdfEmployer: Number(item.hrdf_employer),
      epfWageBase: Number(item.epf_wage_base),
      socsoWageBase: Number(item.socso_wage_base),
      pcbWageBase: Number(item.pcb_wage_base),
    };
  });
}

const KWSP_NAME_DISALLOWED = /[^A-Za-z0-9 @'/\-().\\]/g;

function formatMyKad(ic: string): string {
  const digits = digitsOnly(ic);
  return digits.length === 12 ? `${digits.slice(0, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}` : ic.trim();
}

/**
 * KWSP Form A for e-Caruman (i-Akaun Majikan CSV): member no., IC no. (######-##-####),
 * name, wages (2 decimals), employer share and employee share (whole ringgit). No header row.
 */
export function buildEpfFile(rows: StatutoryExportRow[]): string {
  return rows
    .filter((row) => row.epfEmployee > 0 || row.epfEmployer > 0)
    .map((row) =>
      [
        digitsOnly(row.epfNumber),
        hasMyKad(row) ? formatMyKad(row.icNumber) : (row.passportNumber ?? "").replace(/\s/g, ""),
        row.employeeName.replace(KWSP_NAME_DISALLOWED, "").replace(/\s+/g, " ").trim().slice(0, 80),
        row.epfWageBase.toFixed(2),
        Math.round(row.epfEmployer).toFixed(0),
        Math.round(row.epfEmployee).toFixed(0),
      ].join(","),
    )
    .join("\r\n");
}

export const KWSP_ECARUMAN_FIELD_COUNT = 6;

/**
 * PERKESO combined Act 4 (SOCSO) + Act 800 (EIS) text file per Pekeliling Majikan Bil. 1/2026:
 * 278-char records, column 11 (239-244) carries the SKBBK / LINDUNG 24 Jam employee share.
 */
export function buildSocsoFile(rows: StatutoryExportRow[], employerCode: string, month: string): string {
  const monthField = toPerkesoMonth(month);
  return rows
    .map((row) => {
      const identifier = hasMyKad(row)
        ? digitsOnly(row.icNumber)
        : (row.sswNumber || row.socsoNumber || row.passportNumber || row.icNumber).replace(/[\s-]/g, "");
      return [
        padRight(employerCode, 12),
        padRight("", 20),
        padRight(identifier.slice(0, 12), 12),
        padRight(row.employeeName.slice(0, 150), 150),
        padRight(monthField, 6),
        cents(row.socsoWageBase, 14),
        cents(row.socsoEmployer, 6),
        cents(row.socsoEmployee, 6),
        cents(row.eisEmployer, 6),
        cents(row.eisEmployee, 6),
        cents(row.lindungEmployee ?? 0, 6),
        " ".repeat(14),
        " ".repeat(20),
      ].join("");
    })
    .join("\n");
}

export const PERKESO_ASSIST_RECORD_LENGTH = 278;

/** LHDN numbers are digits only, right-justified with zeroes (e.g. E 908915-10 -> 0090891510). */
export function lhdnNumber(value: string | null | undefined, length: number): string {
  return padLeft(digitsOnly(value), length);
}

export const CP39_HEADER_LENGTH = 57;
export const CP39_DETAIL_LENGTH = 136;

/**
 * LHDN e-Data PCB / CP39 text file per "Specification Format for MTD Text File Data"
 * (computerised MTD specification 2026/2027, Exhibit 4). File name: <employer no><mm>_<yyyy>.txt.
 */
export function buildPcbFile(
  rows: StatutoryExportRow[],
  input: { employerNumber: string; hqEmployerNumber?: string; year: number; month: number },
): { fileName: string; content: string } {
  const records = rows.filter((row) => row.pcb > 0 || (row.cp38 ?? 0) > 0);
  const employerNo = lhdnNumber(input.employerNumber, 10);
  const hqNo = lhdnNumber(input.hqEmployerNumber || input.employerNumber, 10);
  const month = String(input.month).padStart(2, "0");
  const totalMtd = records.reduce((sum, row) => sum + row.pcb, 0);
  const cp38Rows = records.filter((row) => (row.cp38 ?? 0) > 0);
  const totalCp38 = cp38Rows.reduce((sum, row) => sum + (row.cp38 ?? 0), 0);

  const header = [
    "H",
    hqNo,
    employerNo,
    String(input.year).padStart(4, "0"),
    month,
    cents(totalMtd, 10),
    padLeft(String(records.filter((row) => row.pcb > 0).length), 5),
    cents(totalCp38, 10),
    padLeft(String(cp38Rows.length), 5),
  ].join("");

  const details = records.map((row) => {
    const myKad = hasMyKad(row);
    return [
      "D",
      lhdnNumber(row.taxNumber, 11),
      padRight(row.employeeName.toUpperCase(), 60),
      padRight("", 12),
      padRight(myKad ? digitsOnly(row.icNumber) : "", 12),
      padRight(myKad ? "" : (row.passportNumber ?? "").replace(/\s/g, ""), 12),
      padRight(myKad ? "" : (row.passportCountry ?? "").toUpperCase(), 2),
      cents(row.pcb, 8),
      cents(row.cp38 ?? 0, 8),
      padRight(row.employeeNumber, 10),
    ].join("");
  });

  return {
    fileName: `${employerNo}${month}_${input.year}.txt`,
    content: [header, ...details].join("\r\n"),
  };
}

/**
 * HRD Corp levy worksheet. HRD Corp collects the levy through its portal (no upload format),
 * so this is a reconciliation CSV of the levy computed per employee.
 */
export function buildHrdfFile(rows: StatutoryExportRow[]): string {
  const levied = rows.filter((row) => row.hrdfEmployer > 0);
  const total = levied.reduce((sum, row) => sum + row.hrdfEmployer, 0);
  return [
    "Employee No,Employee Name,IC / Passport,Monthly Wages,HRD Levy",
    ...levied.map((row) =>
      [
        row.employeeNumber,
        `"${row.employeeName.replace(/"/g, "'")}"`,
        hasMyKad(row) ? formatMyKad(row.icNumber) : row.passportNumber ?? "",
        row.epfWageBase.toFixed(2),
        row.hrdfEmployer.toFixed(2),
      ].join(","),
    ),
    `TOTAL,,,,${total.toFixed(2)}`,
  ].join("\n");
}
