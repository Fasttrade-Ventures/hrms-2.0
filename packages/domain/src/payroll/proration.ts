import { countWorkingDays } from "../leave/working-days";
import { money, type Money } from "../money";

export function workingDaysInPeriod(
  periodStart: string,
  periodEnd: string,
  holidays: string[] = [],
): number {
  return countWorkingDays(new Date(`${periodStart.slice(0, 10)}T00:00:00`), new Date(`${periodEnd.slice(0, 10)}T00:00:00`), {
    weekendMode: "sat_sun",
    holidays,
  });
}

export function prorateMonthlySalary(
  monthlySalary: Money,
  employedWorkingDays: number,
  totalWorkingDays: number,
): Money {
  if (totalWorkingDays <= 0 || employedWorkingDays <= 0) return money(0);
  if (employedWorkingDays >= totalWorkingDays) return monthlySalary.toDecimalPlaces(2);
  return monthlySalary.mul(employedWorkingDays).div(totalWorkingDays).toDecimalPlaces(2);
}

export function unpaidLeaveDeduction(
  monthlySalary: Money,
  unpaidDays: number,
  totalWorkingDays: number,
): Money {
  if (unpaidDays <= 0 || totalWorkingDays <= 0) return money(0);
  return monthlySalary.mul(unpaidDays).div(totalWorkingDays).toDecimalPlaces(2);
}

function utcDay(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

/** Inclusive calendar days, the divisor for Employment Act 1955 s.18A incomplete-month pay. */
export function calendarDaysInPeriod(periodStart: string, periodEnd: string): number {
  return Math.max(0, utcDay(periodEnd) - utcDay(periodStart) + 1);
}

/** Calendar days employed in the period, from the later of join date and period start to the last working date. */
export function employedCalendarDays(
  joinDate: string,
  periodStart: string,
  periodEnd: string,
  lastWorkingDate?: string | null,
): number {
  const start = joinDate > periodStart ? joinDate : periodStart;
  const end = lastWorkingDate && lastWorkingDate < periodEnd ? lastWorkingDate : periodEnd;
  if (start > end) return 0;
  return calendarDaysInPeriod(start, end);
}

export function employedWorkingDays(
  joinDate: string,
  periodStart: string,
  periodEnd: string,
  holidays: string[] = [],
): number {
  const start = joinDate > periodStart ? joinDate : periodStart;
  if (start > periodEnd) return 0;
  return workingDaysInPeriod(start, periodEnd, holidays);
}
