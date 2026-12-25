export const NES_ANNUAL_LEAVE_WEEKS = 4;
export const NES_PERSONAL_CARERS_DAYS = 10;
export const NES_COMPASSIONATE_DAYS_PER_OCCASION = 2;
export const NES_FDV_LEAVE_DAYS = 10;
export const NES_WORKING_DAYS_PER_WEEK = 5;

export function defaultAnnualLeaveDays(country: "MY" | "AU"): number {
  return country === "AU" ? NES_ANNUAL_LEAVE_WEEKS * NES_WORKING_DAYS_PER_WEEK : 14;
}

export function paidAnnualLeaveDays(input: {
  country: "MY" | "AU";
  employmentBasis: "full_time" | "part_time" | "casual" | null;
  storedDays: number;
}): number {
  if (input.country === "AU" && input.employmentBasis === "casual") return 0;
  return input.storedDays;
}

/** NES compassionate leave is 2 days per occasion, not a 2-day annual cap. */
export function compassionateLeaveRemainingDays(input: {
  country: "MY" | "AU";
  requestedDaysThisOccasion: number;
}): number {
  if (input.country !== "AU") return Number.POSITIVE_INFINITY;
  return Math.max(0, NES_COMPASSIONATE_DAYS_PER_OCCASION - input.requestedDaysThisOccasion);
}

export type LeaveLiabilityInput = {
  country: "MY" | "AU";
  remainingDays: number;
  basicSalary: number;
  hourlyRate: number | null;
  standardDayHours: number;
  workingDaysPerMonth: number | null;
};

export function leaveLiabilityAmount(input: LeaveLiabilityInput): number {
  if (input.country === "AU") {
    if (input.standardDayHours <= 0) throw new Error("standardDayHours must be positive.");
    const rate =
      input.hourlyRate !== null && input.hourlyRate > 0
        ? input.hourlyRate
        : input.basicSalary > 0
          ? input.basicSalary / (52 * input.standardDayHours)
          : 0;
    return Math.round(input.remainingDays * input.standardDayHours * rate * 100) / 100;
  }
  const workingDays =
    input.workingDaysPerMonth !== null && input.workingDaysPerMonth > 0 ? input.workingDaysPerMonth : 21;
  return input.remainingDays * (input.basicSalary / workingDays);
}
