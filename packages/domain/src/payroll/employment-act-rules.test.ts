import { describe, expect, it } from "vitest";

import { money } from "../money";
import {
  eaCheckPayrollCompliance,
  eaIncompleteMonthProration,
  eaNoticePeriodWeeks,
  eaJurisdictionNote,
  eaTerminationBenefit,
  eaTerminationBenefitAmount,
  eaTerminationBenefitDaysPerYear,
  eaUnpaidLeaveDeductionOrp,
  malaysiaMaxWeeklyHours,
  malaysiaNoticePeriodWeeks,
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

describe("eaTerminationBenefit", () => {
  const monthly = { monthlyBasic: money(2600) };

  it("is not payable under 12 months of service", () => {
    const result = eaTerminationBenefit({ ...monthly, joinDate: "2026-01-10", terminationDate: "2026-12-31" });
    expect(result.eligible).toBe(false);
    expect(result.amount.toNumber()).toBe(0);
  });

  it("pays 10 days a year under 2 years, pro-rated to the nearest month", () => {
    const result = eaTerminationBenefit({ ...monthly, joinDate: "2025-01-01", terminationDate: "2026-07-20" });
    expect(result.monthsOfService).toBe(19);
    expect(result.daysPerYear).toBe(10);
    expect(result.amount.toNumber()).toBe(1583.33);
  });

  it("pays 15 and 20 days a year from 2 and 5 completed years", () => {
    expect(eaTerminationBenefit({ ...monthly, joinDate: "2023-06-01", terminationDate: "2026-06-01" }).amount.toNumber()).toBe(4500);
    const senior = eaTerminationBenefit({ ...monthly, joinDate: "2019-06-01", terminationDate: "2026-06-01" });
    expect(senior.daysPerYear).toBe(20);
    expect(senior.amount.toNumber()).toBe(14000);
    expect(senior.noticeWeeks).toBe(8);
  });

  it("does not pay the statutory benefit above RM4,000 unless the worker is First Schedule", () => {
    const high = { monthlyBasic: money(6500), joinDate: "2019-06-01", terminationDate: "2026-06-01" };
    expect(eaTerminationBenefit(high).eligible).toBe(false);
    expect(eaTerminationBenefit(high).amount.toNumber()).toBe(0);
    expect(eaTerminationBenefit({ ...high, firstScheduleManualWorker: true }).amount.toNumber()).toBe(35000);
  });

  it("uses the daily rate for daily-rated employees", () => {
    const result = eaTerminationBenefit({
      monthlyBasic: money(0),
      payBasis: "daily",
      dailyRate: money(80),
      joinDate: "2024-01-01",
      terminationDate: "2026-01-01",
    });
    expect(result.amount.toNumber()).toBe(2400);
  });
});

describe("eaJurisdictionNote", () => {
  it("flags Sabah and Sarawak branches only", () => {
    expect(eaJurisdictionNote("KK", "Sabah")).toMatch(/Sabah Labour Ordinance \(Cap. 67\)/);
    expect(eaJurisdictionNote("Kuching", "Sarawak")).toMatch(/Sarawak Labour Ordinance \(Cap. 76\)/);
    expect(eaJurisdictionNote("HQ", "W.P. Kuala Lumpur")).toBeNull();
    expect(eaJurisdictionNote("Labuan", "W.P. Labuan")).toBeNull();
    expect(eaJurisdictionNote("HQ", null)).toBeNull();
  });
});

describe("Sabah and Sarawak labour rules", () => {
  it("caps Sabah at 45 hours and Sarawak at 48 hours", () => {
    expect(malaysiaMaxWeeklyHours("Sabah")).toBe(45);
    expect(malaysiaMaxWeeklyHours("Sarawak")).toBe(48);
    expect(malaysiaMaxWeeklyHours("Selangor")).toBe(45);
  });

  it("uses the same 4/6/8 week notice periods under Cap. 67 and Cap. 76", () => {
    expect(malaysiaNoticePeriodWeeks(1, "Sabah")).toBe(4);
    expect(malaysiaNoticePeriodWeeks(3, "Sarawak")).toBe(6);
    expect(malaysiaNoticePeriodWeeks(5, "Sabah")).toBe(8);
  });
});
