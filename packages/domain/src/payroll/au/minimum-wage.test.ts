import { describe, expect, it } from "vitest";

import { australianMinimumWageFlags } from "./minimum-wage";
import { unusedLeaveTerminationWithholding } from "./termination";
import { loadPaygSchedule } from "./payg";

describe("Australian minimum wage", () => {
  it("flags an hourly rate below $26.44", () => {
    expect(australianMinimumWageFlags({ hourlyRate: 26.43 })).toEqual(["below_minimum_wage"]);
    expect(australianMinimumWageFlags({ hourlyRate: 26.44 })).toEqual([]);
  });

  it("flags a rate below the award classification", () => {
    expect(australianMinimumWageFlags({ hourlyRate: 26.5, awardHourlyRate: 26.97 })).toEqual([
      "below_award_rate",
    ]);
  });
});

describe("Schedule 7 unused leave", () => {
  const schedule = loadPaygSchedule({
    sourceUrl: "https://example.test/payg",
    effectiveFrom: "2026-07-01",
    effectiveTo: "2027-06-30",
    checksum: "x",
    formulas: {
      scales: {
        no_tax_free_threshold: [{ lessThan: null, a: 0.32, b: 0 }],
        tax_free_threshold: [{ lessThan: null, a: 0.32, b: 0 }],
        foreign_resident: [{ lessThan: null, a: 0.3, b: 0.3 }],
        full_medicare_exemption: [{ lessThan: null, a: 0.3, b: 0 }],
        half_medicare_exemption: [{ lessThan: null, a: 0.31, b: 0 }],
      },
      studyLoan: {
        taxFreeThreshold: [{ lessThan: null, a: 0, b: 0 }],
        noTaxFreeThreshold: [{ lessThan: null, a: 0, b: 0 }],
      },
      noTfnRate: { resident: 0.47, foreignResident: 0.45 },
    },
  });

  it("withholds 32% on a genuine redundancy and 47% when no TFN was given", () => {
    expect(
      unusedLeaveTerminationWithholding({
        amount: 1000,
        reason: "genuine_redundancy",
        tfnProvided: true,
        foreignResident: false,
        workingHolidayMaker: false,
        taxFreeThreshold: true,
        studyLoan: false,
        frequency: "weekly",
        schedule,
      }),
    ).toBe(320);
    expect(
      unusedLeaveTerminationWithholding({
        amount: 1000.75,
        reason: "normal",
        tfnProvided: false,
        foreignResident: false,
        workingHolidayMaker: false,
        taxFreeThreshold: true,
        studyLoan: false,
        frequency: "weekly",
        schedule,
      }),
    ).toBe(470);
  });
});
