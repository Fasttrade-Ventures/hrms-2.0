import { money, type Money } from "../money";

/**
 * Overtime Pay calculation:
 * - If hourlyRateOverride is provided and > 0, calculates: hourlyRateOverride × multiplier × hours.
 * - Otherwise uses the Employment Act 1955 hourly rate (s.60A(3), s.60I): the ordinary rate of
 *   pay (monthlyBasic / divisor) divided by the normal hours of work in a day.
 */
export function computeOtPay(
  hours: number,
  multiplier: number,
  monthlyBasic: Money,
  divisor = 26,
  hourlyRateOverride?: Money | null,
  normalHoursPerDay = 8,
): Money {
  if (hours <= 0) return money(0);
  if (hourlyRateOverride && hourlyRateOverride.gt(0)) {
    return hourlyRateOverride.mul(hours).mul(multiplier).toDecimalPlaces(2);
  }
  if (divisor <= 0 || normalHoursPerDay <= 0) return money(0);
  return monthlyBasic
    .div(divisor)
    .div(normalHoursPerDay)
    .mul(hours)
    .mul(multiplier)
    .toDecimalPlaces(2);
}

export type EaDayType = "normal" | "rest_day" | "public_holiday";

/** Employment Act First Schedule: statutory overtime rates apply to employees earning up to RM4,000 a month. */
export const EA_OVERTIME_WAGE_CEILING = 4000;

/**
 * Employment Act 1955 overtime and rest-day / public-holiday pay for the hours worked on one day.
 * - Normal working day, beyond normal hours (s.60A(3)(a)): 1.5x hourly rate.
 * - Rest day (s.60(3)): up to half the normal hours, half a day's wages (one day if daily/hourly rated);
 *   up to normal hours, one day's wages (two days if daily/hourly rated); beyond normal hours 2x hourly.
 * - Public holiday (s.60D(3)): two days' wages for work within normal hours; beyond normal hours 3x hourly.
 * Ordinary rate of pay = monthly wages / 26 (s.60I(1A)); hourly rate = ORP / normal hours per day.
 */
export function eaOvertimePay(input: {
  dayType: EaDayType;
  hours: number;
  monthlyBasic: Money;
  normalHoursPerDay?: number;
  payBasis?: string;
  hourlyRate?: Money | null;
  dailyRate?: Money | null;
}): Money {
  const normal = input.normalHoursPerDay && input.normalHoursPerDay > 0 ? input.normalHoursPerDay : 8;
  if (input.hours <= 0) return money(0);
  const orp =
    input.payBasis === "hourly" && input.hourlyRate?.gt(0)
      ? input.hourlyRate.mul(normal)
      : input.payBasis === "daily" && input.dailyRate?.gt(0)
        ? input.dailyRate
        : input.monthlyBasic.div(26);
  const hrp = orp.div(normal);
  const monthlyRated = input.payBasis !== "hourly" && input.payBasis !== "daily";
  const within = Math.min(input.hours, normal);
  const beyond = Math.max(0, input.hours - normal);

  let pay: Money;
  if (input.dayType === "normal") {
    pay = hrp.mul(1.5).mul(input.hours);
  } else if (input.dayType === "rest_day") {
    const days = within <= normal / 2 ? (monthlyRated ? 0.5 : 1) : monthlyRated ? 1 : 2;
    pay = orp.mul(days).add(hrp.mul(2).mul(beyond));
  } else {
    pay = orp.mul(2).add(hrp.mul(3).mul(beyond));
  }
  return pay.toDecimalPlaces(2);
}
