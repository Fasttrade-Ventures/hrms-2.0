import { describe, expect, it } from "vitest";

import { loadPaygSchedule, lookupPaygWithholding, requirePaygSchedule, type PaygSchedule } from "./payg";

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

  it("rejects a schedule file with no source", () => {
    expect(() => loadPaygSchedule({ ...schedule, sourceUrl: "" })).toThrow("PAYG schedule is missing sourceUrl.");
  });
});
