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
