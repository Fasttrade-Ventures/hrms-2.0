import { describe, expect, it } from "vitest";

import { money } from "../money";
import {
  eaCheckPayrollCompliance,
  eaIncompleteMonthProration,
  eaNoticePeriodWeeks,
  eaTerminationBenefitAmount,
  eaTerminationBenefitDaysPerYear,
  eaUnpaidLeaveDeductionOrp,
} from "./employment-act-rules";

describe("Employment Act 1955 payroll & termination rules", () => {
  it("prorates incomplete months by calendar days (s.18A)", () => {
    expect(eaIncompleteMonthProration(money(3100), 15, 31).toNumber()).toBe(1500);
    expect(eaIncompleteMonthProration(money(3100), 31, 31).toNumber()).toBe(3100);
  });

  it("calculates unpaid leave deduction on 26-day ORP (s.60I)", () => {
    expect(eaUnpaidLeaveDeductionOrp(money(2600), 2).toNumber()).toBe(200);
  });

  it("flags minimum wage, 50% deduction cap, 104h OT limit, and s.19 pay date", () => {
    const warnings = eaCheckPayrollCompliance({
      monthlyBasic: 1500,
      grossWages: 2000,
      nonStatutoryDeductions: 1100,
      monthlyOvertimeHours: 110,
      periodEnd: "2026-12-31",
      payDate: "2027-01-10",
    });
    expect(warnings.map((w) => w.code)).toEqual([
      "below_minimum_wage",
      "deduction_cap_exceeded",
      "overtime_limit_exceeded",
      "late_wage_payment",
    ]);

    expect(
      eaCheckPayrollCompliance({
        monthlyBasic: 3000,
        grossWages: 3000,
        nonStatutoryDeductions: 500,
        monthlyOvertimeHours: 20,
        periodEnd: "2026-12-31",
        payDate: "2027-01-05",
      }),
    ).toEqual([]);
  });

  it("computes s.12 notice period and termination benefits", () => {
    expect(eaNoticePeriodWeeks(1)).toBe(4);
    expect(eaNoticePeriodWeeks(3)).toBe(6);
    expect(eaNoticePeriodWeeks(5)).toBe(8);

    expect(eaTerminationBenefitDaysPerYear(1)).toBe(10);
    expect(eaTerminationBenefitDaysPerYear(3)).toBe(15);
    expect(eaTerminationBenefitDaysPerYear(6)).toBe(20);

    expect(eaTerminationBenefitAmount({ monthlyBasic: money(2600), yearsOfService: 0.5 }).toNumber()).toBe(0);
    // 2600 / 26 = RM100 ORP; 3 yrs => 15 days/yr => 100 * 15 * 3 = RM4,500
    expect(eaTerminationBenefitAmount({ monthlyBasic: money(2600), yearsOfService: 3 }).toNumber()).toBe(4500);
  });
});
