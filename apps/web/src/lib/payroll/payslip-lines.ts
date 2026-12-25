export type PayslipComponentRow = {
  code: string;
  name: string;
  componentType: string;
  amount: number;
};

/** Deductions the PDF prints from the payrun item columns, so component rows must not repeat them. */
export const PDF_FIXED_DEDUCTION_CODES: ReadonlySet<string> = new Set([
  "DED_EPF",
  "DED_SOCSO",
  "DED_EIS",
  "DED_PCB",
  "DED_PAYG",
]);

/**
 * Splits stored component rows for a payslip. Negative deduction rows (unpaid leave, advances) are pay
 * lines already netted into gross, so they belong with earnings; positive deduction rows (EPF, SOCSO,
 * EIS, PCB, LINDUNG 24 Jam, zakat) come off gross. Employer contributions are never earnings.
 */
export function splitPayslipComponents<T extends PayslipComponentRow>(rows: T[]): {
  earnings: T[];
  deductions: T[];
  employer: T[];
} {
  const earnings: T[] = [];
  const deductions: T[] = [];
  const employer: T[] = [];
  for (const row of rows) {
    if (row.componentType === "employer" || row.code.startsWith("ER_")) employer.push(row);
    else if (row.componentType === "deduction" && row.amount > 0) deductions.push(row);
    else earnings.push(row);
  }
  return { earnings, deductions, employer };
}
