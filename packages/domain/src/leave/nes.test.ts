import { describe, expect, it } from "vitest";

import {
  NES_ANNUAL_LEAVE_WEEKS,
  NES_COMPASSIONATE_DAYS_PER_OCCASION,
  NES_FDV_LEAVE_DAYS,
  NES_PERSONAL_CARERS_DAYS,
  defaultAnnualLeaveDays,
  leaveLiabilityAmount,
  paidAnnualLeaveDays,
} from "./nes";

describe("NES counts", () => {
  it("uses the National Employment Standards week and day counts", () => {
    expect(NES_ANNUAL_LEAVE_WEEKS).toBe(4);
    expect(defaultAnnualLeaveDays("AU")).toBe(20);
    expect(defaultAnnualLeaveDays("MY")).toBe(14);
    expect(NES_PERSONAL_CARERS_DAYS).toBe(10);
    expect(NES_COMPASSIONATE_DAYS_PER_OCCASION).toBe(2);
    expect(NES_FDV_LEAVE_DAYS).toBe(10);
  });
});

describe("paidAnnualLeaveDays", () => {
  it("gives an Australian casual no paid annual leave", () => {
    expect(paidAnnualLeaveDays({ country: "AU", employmentBasis: "casual", storedDays: 20 })).toBe(0);
    expect(paidAnnualLeaveDays({ country: "AU", employmentBasis: "full_time", storedDays: 20 })).toBe(20);
    expect(paidAnnualLeaveDays({ country: "MY", employmentBasis: "casual", storedDays: 14 })).toBe(14);
  });
});

describe("leaveLiabilityAmount", () => {
  it("keeps the Malaysian salary divided by working days", () => {
    expect(leaveLiabilityAmount({
      country: "MY",
      remainingDays: 10,
      basicSalary: 4200,
      hourlyRate: null,
      standardDayHours: 8,
      workingDaysPerMonth: 21,
    })).toBe(2000);
  });

  it("uses 21 working days for Malaysia when the profile has none", () => {
    expect(leaveLiabilityAmount({
      country: "MY",
      remainingDays: 10,
      basicSalary: 4200,
      hourlyRate: 30,
      standardDayHours: 8,
      workingDaysPerMonth: null,
    })).toBe(2000);
  });

  it("values Australian leave at hourly rate times standard day hours", () => {
    expect(leaveLiabilityAmount({
      country: "AU",
      remainingDays: 2,
      basicSalary: 0,
      hourlyRate: 30,
      standardDayHours: 7.6,
      workingDaysPerMonth: 21,
    })).toBe(456);
  });

  it("derives an Australian hourly rate from salary and a 52-week year, not from 21 days", () => {
    expect(leaveLiabilityAmount({
      country: "AU",
      remainingDays: 1,
      basicSalary: 3952,
      hourlyRate: null,
      standardDayHours: 7.6,
      workingDaysPerMonth: 21,
    })).toBe(76);
  });

  it("rejects a non-positive Australian standard day", () => {
    expect(() => leaveLiabilityAmount({
      country: "AU",
      remainingDays: 1,
      basicSalary: 1000,
      hourlyRate: null,
      standardDayHours: 0,
      workingDaysPerMonth: 21,
    })).toThrow("standardDayHours must be positive.");
  });
});
