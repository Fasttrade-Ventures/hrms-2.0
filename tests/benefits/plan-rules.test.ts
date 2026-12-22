import { describe, expect, it } from "vitest";

import {
  assertEnrollmentDates,
  cleanPromoCode,
  formatRinggit,
  isBenefitPerkCategory,
  isBenefitPlanCategory,
  isEnrollmentCurrent,
  parseDependentsCount,
  parseIsoDate,
  parseMoneyInput,
} from "@/lib/benefits/plan-rules";

describe("benefit plan rules", () => {
  it("accepts blank or two-decimal money and rejects the rest", () => {
    expect(parseMoneyInput("", "Limit")).toBeNull();
    expect(parseMoneyInput("280", "Limit")).toBe(280);
    expect(parseMoneyInput("280.5", "Limit")).toBe(280.5);
    expect(() => parseMoneyInput("-5", "Limit")).toThrow("Limit must be a number");
    expect(() => parseMoneyInput("1.234", "Limit")).toThrow("Limit must be a number");
    expect(() => parseMoneyInput("abc", "Limit")).toThrow("Limit must be a number");
  });

  it("validates ISO dates", () => {
    expect(parseIsoDate("2026-01-05", "Effective date")).toBe("2026-01-05");
    expect(() => parseIsoDate("05/01/2026", "Effective date")).toThrow("not a valid date");
    expect(() => parseIsoDate("2026-13-40", "Effective date")).toThrow("not a valid date");
  });

  it("rejects an end date before the start date", () => {
    expect(() => assertEnrollmentDates("2026-03-01", "2026-02-28")).toThrow("cannot be before");
    expect(() => assertEnrollmentDates("2026-03-01", "2026-03-01")).not.toThrow();
    expect(() => assertEnrollmentDates("2026-03-01", null)).not.toThrow();
  });

  it("treats an enrollment as current from its start date until its inclusive end date", () => {
    const today = "2026-12-23";
    expect(isEnrollmentCurrent({ effective_date: "2026-01-01", end_date: null }, today)).toBe(true);
    expect(
      isEnrollmentCurrent({ effective_date: "2026-01-01", end_date: "2026-12-23" }, today),
    ).toBe(true);
    expect(
      isEnrollmentCurrent({ effective_date: "2026-01-01", end_date: "2026-12-22" }, today),
    ).toBe(false);
    expect(isEnrollmentCurrent({ effective_date: "2027-01-01", end_date: null }, today)).toBe(
      false,
    );
  });

  it("keeps dependents between 0 and 20", () => {
    expect(parseDependentsCount("")).toBe(0);
    expect(parseDependentsCount("3")).toBe(3);
    expect(() => parseDependentsCount("21")).toThrow("0 to 20");
    expect(() => parseDependentsCount("-1")).toThrow("0 to 20");
  });

  it("checks categories and promo codes", () => {
    expect(isBenefitPlanCategory("Medical")).toBe(true);
    expect(isBenefitPlanCategory("Fitness")).toBe(false);
    expect(isBenefitPerkCategory("Food & Drink")).toBe(true);
    expect(cleanPromoCode("  HIRIX20 ")).toBe("HIRIX20");
    expect(() => cleanPromoCode("x".repeat(41))).toThrow("40 characters");
  });

  it("formats amounts in ringgit", () => {
    expect(formatRinggit(100000)).toBe("RM 100,000");
    expect(formatRinggit(280.5)).toBe("RM 280.5");
    expect(formatRinggit(null)).toBe("Not set");
  });
});
