import type { StatutoryExportRow } from "@/lib/payroll/exports/store";
import { KWSP_ECARUMAN_FIELD_COUNT, PERKESO_ASSIST_RECORD_LENGTH } from "@/lib/payroll/exports/statutory";

const IC_PATTERN = /^\d{6}-\d{2}-\d{4}$|^\d{12}$/;

export function validateStatutoryExportRows(rows: StatutoryExportRow[]): string[] {
  const errors: string[] = [];
  if (rows.length === 0) {
    errors.push("No employees in export.");
  }
  for (const row of rows) {
    if (!row.employeeName.trim()) errors.push(`Missing employee name for ${row.employeeNumber}.`);
    if (row.icNumber && row.citizenship !== "foreign" && !IC_PATTERN.test(row.icNumber.replace(/\s/g, ""))) {
      errors.push(`Invalid IC format for ${row.employeeName}.`);
    }
    if (row.grossPay < 0) errors.push(`Negative gross for ${row.employeeName}.`);
  }
  return errors;
}

export function validateEpfExportRows(rows: StatutoryExportRow[], employerNumber: string): string[] {
  const errors: string[] = [];
  if (!employerNumber.trim() || employerNumber === "EMPLOYER") {
    errors.push("Employer EPF number is required.");
  }
  for (const row of rows) {
    if (row.epfEmployee <= 0 && row.epfEmployer <= 0) continue;
    if (!/^\d{1,8}$/.test(row.epfNumber.replace(/\D/g, ""))) {
      errors.push(`EPF member number (up to 8 digits) is missing for ${row.employeeName}.`);
    }
    if (!row.icNumber.replace(/\D/g, "") && !row.passportNumber) {
      errors.push(`IC or passport number is missing for ${row.employeeName}.`);
    }
  }
  return errors;
}

export function validateEpfFileContent(content: string): string[] {
  const errors: string[] = [];
  const lines = content.split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) errors.push("EPF file is empty.");
  for (const line of lines) errors.push(...validateKwspLineLayout(line));
  return errors;
}

export function validatePcbExportRows(rows: StatutoryExportRow[], employerNumber: string): string[] {
  const errors: string[] = [];
  const employerDigits = employerNumber.replace(/\D/g, "");
  if (!employerDigits || employerDigits.length > 10) {
    errors.push("LHDN employer number (E number) is required on the branch for the CP39 file.");
  }
  for (const row of rows) {
    if (row.pcb <= 0 && (row.cp38 ?? 0) <= 0) continue;
    const tin = row.taxNumber.replace(/\D/g, "");
    if (!tin || tin.length > 11) errors.push(`Income tax number is missing or invalid for ${row.employeeName}.`);
    const myKad = row.icNumber.replace(/\D/g, "").length === 12 && row.citizenship !== "foreign";
    if (!myKad && (!row.passportNumber || !row.passportCountry)) {
      errors.push(`Passport number and country code are required for ${row.employeeName} (no MyKad).`);
    }
  }
  return errors;
}

export function validateSocsoFileContent(content: string, employerCode: string): string[] {
  const errors: string[] = [];
  if (!employerCode.trim() || employerCode === "PERKESO") {
    errors.push("Employer SOCSO code is required.");
  }
  const lines = content.split("\n").filter((line) => line.length > 0);
  if (lines.length === 0) errors.push("SOCSO file is empty.");
  for (const line of lines) {
    if (line.length !== PERKESO_ASSIST_RECORD_LENGTH) {
      errors.push(`PERKESO record must be ${PERKESO_ASSIST_RECORD_LENGTH} chars (got ${line.length}).`);
    }
    if (!line.startsWith(employerCode.padEnd(12).slice(0, 12))) {
      errors.push("PERKESO employer code mismatch at record start.");
    }
  }
  return errors;
}

export function validateKwspLineLayout(line: string, expectedFieldCount = KWSP_ECARUMAN_FIELD_COUNT): string[] {
  const errors: string[] = [];
  const parts = line.split(",");
  if (parts.length !== expectedFieldCount) {
    errors.push(`KWSP line must have ${expectedFieldCount} comma fields (got ${parts.length}).`);
  }
  return errors;
}
