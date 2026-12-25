import { describe, expect, it } from "vitest";

import { nesNoticeWeeks, nesRedundancyPay, nesRedundancyWeeks } from "./nes-termination";
import { etpWithholding, genuineRedundancyTaxFreeLimit } from "../payroll/au/etp";

describe("NES notice and redundancy", () => {
  it("uses the Fair Work notice table and the extra week after 45", () => {
    expect(nesNoticeWeeks({ continuousServiceYears: 0.5, age: 30 })).toBe(1);
    expect(nesNoticeWeeks({ continuousServiceYears: 5.25, age: 35 })).toBe(4);
    expect(nesNoticeWeeks({ continuousServiceYears: 2, age: 46 })).toBe(3);
  });

  it("uses the Fair Work redundancy table, including 12 weeks after 10 years", () => {
    expect(nesRedundancyWeeks(3)).toBe(7);
    expect(nesRedundancyWeeks(10)).toBe(12);
    expect(nesRedundancyPay({ continuousServiceYears: 3, weeklyBaseRate: 1000, employeeCount: 20 })).toEqual({
      weeks: 7,
      amount: 7000,
      smallBusinessExempt: false,
    });
    expect(
      nesRedundancyPay({ continuousServiceYears: 3, weeklyBaseRate: 1000, employeeCount: 10 }).smallBusinessExempt,
    ).toBe(true);
  });
});

describe("Schedule 11 ETP withholding", () => {
  it("uses the 2026-27 genuine redundancy tax-free limit", () => {
    expect(genuineRedundancyTaxFreeLimit(5)).toBe(13598 + 5 * 6801);
  });

  it("withholds 32% under preservation age and 47% with no TFN", () => {
    expect(
      etpWithholding({
        taxableComponent: 1000,
        dateOfBirth: "1990-01-01",
        payDate: "2026-12-31",
        tfnProvided: true,
        genuineRedundancy: false,
        otherTaxablePaymentsThisYear: 0,
      }),
    ).toBe(320);
    expect(
      etpWithholding({
        taxableComponent: 1000.75,
        dateOfBirth: "1990-01-01",
        payDate: "2026-12-31",
        tfnProvided: false,
        genuineRedundancy: false,
        otherTaxablePaymentsThisYear: 0,
      }),
    ).toBe(470);
  });
});
