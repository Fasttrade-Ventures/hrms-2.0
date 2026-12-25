import { describe, expect, it } from "vitest";

import { PDF_FIXED_DEDUCTION_CODES, splitPayslipComponents } from "../../apps/web/src/lib/payroll/payslip-lines";

const row = (code: string, componentType: string, amount: number) => ({ code, name: code, componentType, amount });

describe("payslip component split", () => {
  const split = splitPayslipComponents([
    row("BASIC", "earning", 5000),
    row("DED_UNPAID_LEAVE", "deduction", -161.29),
    row("DED_EPF", "deduction", 550),
    row("DED_LINDUNG", "deduction", 37.15),
    row("DED_ZAKAT", "deduction", 50),
    row("ER_EPF", "employer", 650),
    row("ER_HRDF", "earning", 50),
  ]);

  it("keeps netted unpaid leave with earnings so it is not deducted twice", () => {
    expect(split.earnings.map((r) => r.code)).toEqual(["BASIC", "DED_UNPAID_LEAVE"]);
  });

  it("lists employee deductions and never treats employer contributions as pay", () => {
    expect(split.deductions.map((r) => r.code)).toEqual(["DED_EPF", "DED_LINDUNG", "DED_ZAKAT"]);
    expect(split.employer.map((r) => r.code)).toEqual(["ER_EPF", "ER_HRDF"]);
  });

  it("itemises LINDUNG and zakat on the PDF alongside the fixed statutory rows", () => {
    const extra = split.deductions.filter((r) => !PDF_FIXED_DEDUCTION_CODES.has(r.code)).map((r) => r.code);
    expect(extra).toEqual(["DED_LINDUNG", "DED_ZAKAT"]);
  });
});
