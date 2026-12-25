import { describe, expect, it } from "vitest";

import {
  loadPaygSchedule,
  lookupPaygWithholding,
  requirePaygSchedule,
  workingHolidayMakerWithholding,
  type PaygSchedule,
} from "./payg";

const schedule: PaygSchedule = {
  sourceUrl: "https://example.test/payg-fixture",
  effectiveFrom: "2026-07-01",
  effectiveTo: "2027-06-30",
  checksum: "fixture",
  weekly: {
    withTaxFreeThreshold: [{ upTo: 500, withholding: 0 }, { upTo: 2000, withholding: 100 }],
    noTaxFreeThreshold: [{ upTo: 2000, withholding: 180 }],
  },
  biweekly: {
    withTaxFreeThreshold: [{ upTo: 4000, withholding: 200 }],
    noTaxFreeThreshold: [{ upTo: 4000, withholding: 360 }],
  },
  monthly: {
    withTaxFreeThreshold: [{ upTo: 8000, withholding: 400 }],
    noTaxFreeThreshold: [{ upTo: 8000, withholding: 720 }],
  },
  studyLoanWeeklyExtra: [{ upTo: 2000, withholding: 10 }],
  studyLoanBiweeklyExtra: [{ upTo: 4000, withholding: 20 }],
  studyLoanMonthlyExtra: [{ upTo: 8000, withholding: 40 }],
};

const formulaSchedule = loadPaygSchedule({
  sourceUrl: "https://example.test/coefficients",
  effectiveFrom: "2026-07-01",
  effectiveTo: "2027-06-30",
  checksum: "formulas",
  formulas: {
    scales: {
      no_tax_free_threshold: [
        { lessThan: 371, a: 0.2084, b: 11.0185 },
        { lessThan: null, a: 0.32, b: 71.6508 },
      ],
      tax_free_threshold: [
        { lessThan: 2596, a: 0.32, b: 181.7319 },
        { lessThan: null, a: 0.47, b: 655.7704 },
      ],
      foreign_resident: [{ lessThan: null, a: 0.3, b: 0.3 }],
      full_medicare_exemption: [{ lessThan: null, a: 0.3, b: 181.7308 }],
      half_medicare_exemption: [{ lessThan: null, a: 0.31, b: 181.7308 }],
    },
    studyLoan: {
      taxFreeThreshold: [
        { lessThan: 1337, a: 0, b: 0 },
        { lessThan: null, a: 0.15, b: 200.5615 },
      ],
      noTaxFreeThreshold: [{ lessThan: null, a: 0, b: 0 }],
    },
    noTfnRate: { resident: 0.47, foreignResident: 0.45 },
  },
});

describe("PAYG lookup", () => {
  it("withholds the band for the threshold and adds the study-loan extra", () => {
    expect(lookupPaygWithholding({
      taxableEarnings: 1000, frequency: "weekly", taxFreeThreshold: true, studyLoan: false, schedule,
    })).toBe(100);
    expect(lookupPaygWithholding({
      taxableEarnings: 1000, frequency: "weekly", taxFreeThreshold: true, studyLoan: true, schedule,
    })).toBe(110);
    expect(lookupPaygWithholding({
      taxableEarnings: 1000, frequency: "weekly", taxFreeThreshold: false, studyLoan: false, schedule,
    })).toBe(180);
  });

  it("refuses earnings the fixture does not cover and a pay date outside the schedule", () => {
    expect(() => lookupPaygWithholding({
      taxableEarnings: 5000, frequency: "weekly", taxFreeThreshold: true, studyLoan: false, schedule,
    })).toThrow("PAYG schedule has no band for 5000.");
    expect(() => requirePaygSchedule([schedule], "2026-06-30")).toThrow(
      "Australian PAYG schedule is not loaded for 2026-06-30.",
    );
    expect(requirePaygSchedule([schedule], "2026-12-04").checksum).toBe("fixture");
  });

  it("uses the no-threshold study-loan bands when the payee did not claim the threshold", () => {
    const loaded = loadPaygSchedule({
      ...schedule,
      studyLoanNoTaxFreeThreshold: {
        weekly: [{ upTo: 2000, withholding: 25 }],
        biweekly: [{ upTo: 4000, withholding: 50 }],
        monthly: [{ upTo: 8000, withholding: 100 }],
      },
    });
    expect(lookupPaygWithholding({
      taxableEarnings: 1000, frequency: "weekly", taxFreeThreshold: false, studyLoan: true, schedule: loaded,
    })).toBe(205);
    expect(lookupPaygWithholding({
      taxableEarnings: 1000, frequency: "weekly", taxFreeThreshold: true, studyLoan: true, schedule: loaded,
    })).toBe(110);
    expect(() => loadPaygSchedule({ ...schedule, studyLoanNoTaxFreeThreshold: { weekly: [] } })).toThrow(
      "PAYG schedule is missing bands.",
    );
  });

  it("calculates every scale from ATO coefficients with no earnings cap", () => {
    const withhold = (
      taxableEarnings: number,
      frequency: "weekly" | "biweekly" | "monthly",
      extra: Partial<Parameters<typeof lookupPaygWithholding>[0]> = {},
    ) =>
      lookupPaygWithholding({
        taxableEarnings,
        frequency,
        taxFreeThreshold: true,
        studyLoan: false,
        schedule: formulaSchedule,
        ...extra,
      });

    expect(withhold(10_000, "monthly")).toBe(2414);
    expect(withhold(7212.39, "monthly", { studyLoan: true })).toBe(1733);
    expect(withhold(1308.78, "monthly", { taxFreeThreshold: false })).toBe(225);
    expect(withhold(15_000, "weekly")).toBe(6395);
    expect(withhold(2000, "biweekly")).toBe(2 * 139);
    expect(withhold(1000, "weekly", { scale: "foreign_resident" })).toBe(300);
    expect(withhold(1000.75, "weekly", { scale: "no_tfn_resident", studyLoan: true })).toBe(470);
    expect(withhold(1000.75, "weekly", { scale: "no_tfn_foreign_resident" })).toBe(450);
    expect(() =>
      lookupPaygWithholding({
        taxableEarnings: 1000,
        frequency: "weekly",
        taxFreeThreshold: true,
        studyLoan: false,
        schedule,
        scale: "foreign_resident",
      }),
    ).toThrow("This PAYG schedule only covers scales 1 and 2.");
  });

  it("asks for Schedule 15 rates before withholding for a working holiday maker", () => {
    expect(() =>
      lookupPaygWithholding({
        taxableEarnings: 1000,
        frequency: "weekly",
        taxFreeThreshold: false,
        studyLoan: false,
        schedule: formulaSchedule,
        scale: "working_holiday_maker",
      }),
    ).toThrow("This PAYG schedule has no working holiday maker rates.");
  });

  it("uses the rate for payments made before this pay and rounds to the dollar", () => {
    const rates = {
      sourceUrl: "https://example.test/schedule-15",
      rates: [
        { priorPaymentsBelow: 45_001, rate: 0.15 },
        { priorPaymentsBelow: null, rate: 0.45 },
      ],
      noTfnRate: 0.45,
    };
    expect(workingHolidayMakerWithholding({
      taxableEarnings: 1003.99, priorPaymentsThisIncomeYear: 45_000, tfnProvided: true, rates,
    })).toBe(150);
    expect(workingHolidayMakerWithholding({
      taxableEarnings: 1003.99, priorPaymentsThisIncomeYear: 45_001, tfnProvided: true, rates,
    })).toBe(451);
    expect(workingHolidayMakerWithholding({
      taxableEarnings: 1003.99, priorPaymentsThisIncomeYear: 0, tfnProvided: false, rates,
    })).toBe(451);
    expect(() => loadPaygSchedule({
      ...formulaSchedule,
      formulas: { ...formulaSchedule.formulas, workingHolidayMaker: { ...rates, rates: [] } },
    })).toThrow("PAYG schedule has invalid working holiday maker rates.");
  });

  it("rejects a schedule file with no source", () => {
    expect(() => loadPaygSchedule({ ...schedule, sourceUrl: "" })).toThrow("PAYG schedule is missing sourceUrl.");
  });
});
