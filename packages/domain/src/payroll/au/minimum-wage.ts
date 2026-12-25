/** National Minimum Wage from 1 July 2026. Award rates may be higher. */
export const AU_NATIONAL_MINIMUM_HOURLY = 26.44;
export const AU_NATIONAL_MINIMUM_WEEKLY = 1004.9;

export type AustralianMinimumWageInput = {
  hourlyRate?: number | null;
  weeklyPay?: number | null;
  awardHourlyRate?: number | null;
};

/** Flags pay below the National Minimum Wage or below the assigned award classification. */
export function australianMinimumWageFlags(input: AustralianMinimumWageInput): string[] {
  const flags: string[] = [];
  const floor = Math.max(AU_NATIONAL_MINIMUM_HOURLY, input.awardHourlyRate ?? 0);
  if (input.hourlyRate != null && input.hourlyRate > 0 && input.hourlyRate + 1e-9 < floor) {
    flags.push(input.awardHourlyRate ? "below_award_rate" : "below_minimum_wage");
  }
  if (
    (input.hourlyRate == null || input.hourlyRate <= 0) &&
    input.weeklyPay != null &&
    input.weeklyPay > 0 &&
    input.weeklyPay + 1e-9 < AU_NATIONAL_MINIMUM_WEEKLY
  ) {
    flags.push("below_minimum_wage");
  }
  return flags;
}
