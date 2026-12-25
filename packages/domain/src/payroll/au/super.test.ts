import { describe, expect, it } from "vitest";

import {
  paydaySuperDueDate,
  requireSuperRate,
  superGuaranteeAmount,
  superGuaranteeWithAnnualCap,
} from "./super";

describe("super guarantee", () => {
  it("is 12 percent of ordinary time earnings", () => {
    expect(superGuaranteeAmount(1000, 0.12)).toBe(120);
  });

  it("uses the open-ended row and rejects a rate above 20 percent", () => {
    expect(requireSuperRate([{ effectiveFrom: "2025-07-01", effectiveTo: null, rate: 0.12 }], "2026-12-04")).toBe(0.12);
    expect(() => requireSuperRate([{ effectiveFrom: "2025-07-01", effectiveTo: null, rate: 0.25 }], "2026-12-04")).toThrow(
      "Super guarantee rate is not usable.",
    );
    expect(() => requireSuperRate([{ effectiveFrom: "2026-01-01", effectiveTo: "2026-06-30", rate: 0.12 }], "2026-12-04")).toThrow(
      "Super guarantee rate is not loaded for 2026-12-04.",
    );
  });

  it("stops super once year-to-date ordinary time reaches the 2026-27 maximum contribution base", () => {
    expect(
      superGuaranteeWithAnnualCap({
        ordinaryTimeEarnings: 10_000,
        rate: 0.12,
        yearToDateOrdinaryTimeEarnings: 270_830,
      }),
    ).toBe(0);
    expect(
      superGuaranteeWithAnnualCap({
        ordinaryTimeEarnings: 10_000,
        rate: 0.12,
        yearToDateOrdinaryTimeEarnings: 265_830,
      }),
    ).toBe(600);
  });

  it("sets the Payday Super due date 7 business days after payday", () => {
    expect(paydaySuperDueDate("2026-12-31")).toBe("2027-01-11");
  });
});
