import { money, type Money } from "../money";

/** Peninsular Malaysia Employment Act 1955 statutory payroll & termination constants. */
export const EA_MINIMUM_WAGE_RM = 1700;
export const EA_MAX_DEDUCTION_RATIO = 0.5;
export const EA_MAX_MONTHLY_OVERTIME_HOURS = 104;
export const EA_MAX_WEEKLY_HOURS = 45;
export const EA_WAGE_PAYMENT_DEADLINE_DAYS = 7;

/** Minimum Wages Order 2024: hourly rate, and daily rate by working days per week. */
export const EA_MINIMUM_HOURLY_RM = 8.72;
export const EA_MINIMUM_DAILY_RM: Record<number, number> = { 4: 98.08, 5: 78.46, 6: 65.38 };

export type EaComplianceWarning = {
  code:
    | "below_minimum_wage"
    | "deduction_cap_exceeded"
    | "overtime_limit_exceeded"
    | "late_wage_payment";
  message: string;
};

/** EA 1955 s.18A: incomplete month proration uses calendar days in the wage period. */
export function eaIncompleteMonthProration(
  monthlySalary: Money,
  eligibleCalendarDays: number,
  totalCalendarDaysInMonth: number,
): Money {
  if (totalCalendarDaysInMonth <= 0 || eligibleCalendarDays <= 0) return money(0);
  if (eligibleCalendarDays >= totalCalendarDaysInMonth) return monthlySalary.toDecimalPlaces(2);
  return monthlySalary
    .mul(eligibleCalendarDays)
    .div(totalCalendarDaysInMonth)
    .toDecimalPlaces(2);
}

/** EA 1955 s.60I: unpaid leave deduction using the 26-day Ordinary Rate of Pay (ORP). */
export function eaUnpaidLeaveDeductionOrp(
  monthlySalary: Money,
  unpaidDays: number,
  divisor = 26,
): Money {
  if (unpaidDays <= 0 || divisor <= 0) return money(0);
  return monthlySalary.div(divisor).mul(unpaidDays).toDecimalPlaces(2);
}

/**
 * Checks Malaysian payroll figures against key Employment Act 1955 limits:
 * - Minimum Wages Order 2024 (RM1,700/month)
 * - s.24(8) 50% deduction cap
 * - 104-hour monthly overtime limit
 * - s.19 7-day wage payment deadline
 */
export function eaCheckPayrollCompliance(input: {
  monthlyBasic?: number;
  /** Monthly, daily or hourly rated. Omitted means monthly. */
  payBasis?: string;
  hourlyRate?: number | null;
  dailyRate?: number | null;
  workDaysPerWeek?: number;
  grossWages?: number;
  nonStatutoryDeductions?: number;
  monthlyOvertimeHours?: number;
  periodEnd?: string;
  payDate?: string;
}): EaComplianceWarning[] {
  const warnings: EaComplianceWarning[] = [];

  if (input.payBasis === "hourly") {
    if (input.hourlyRate != null && input.hourlyRate > 0 && input.hourlyRate < EA_MINIMUM_HOURLY_RM) {
      warnings.push({
        code: "below_minimum_wage",
        message: `Hourly rate RM${input.hourlyRate.toFixed(2)} is below the RM${EA_MINIMUM_HOURLY_RM} minimum.`,
      });
    }
  } else if (input.payBasis === "daily") {
    const minimumDaily = EA_MINIMUM_DAILY_RM[input.workDaysPerWeek ?? 6] ?? EA_MINIMUM_DAILY_RM[6]!;
    if (input.dailyRate != null && input.dailyRate > 0 && input.dailyRate < minimumDaily) {
      warnings.push({
        code: "below_minimum_wage",
        message: `Daily rate RM${input.dailyRate.toFixed(2)} is below the RM${minimumDaily} minimum.`,
      });
    }
  } else if (
    input.monthlyBasic !== undefined &&
    input.monthlyBasic > 0 &&
    input.monthlyBasic < EA_MINIMUM_WAGE_RM
  ) {
    warnings.push({
      code: "below_minimum_wage",
      message: `Basic salary RM${input.monthlyBasic.toFixed(2)} is below the RM${EA_MINIMUM_WAGE_RM} minimum wage.`,
    });
  }

  if (
    input.grossWages !== undefined &&
    input.grossWages > 0 &&
    input.nonStatutoryDeductions !== undefined &&
    input.nonStatutoryDeductions > input.grossWages * EA_MAX_DEDUCTION_RATIO
  ) {
    warnings.push({
      code: "deduction_cap_exceeded",
      message: `Deductions (RM${input.nonStatutoryDeductions.toFixed(2)}) exceed the EA s.24(8) 50% cap of RM${(input.grossWages * EA_MAX_DEDUCTION_RATIO).toFixed(2)}.`,
    });
  }

  if (
    input.monthlyOvertimeHours !== undefined &&
    input.monthlyOvertimeHours > EA_MAX_MONTHLY_OVERTIME_HOURS
  ) {
    warnings.push({
      code: "overtime_limit_exceeded",
      message: `Monthly overtime (${input.monthlyOvertimeHours}h) exceeds the ${EA_MAX_MONTHLY_OVERTIME_HOURS}-hour statutory limit.`,
    });
  }

  if (input.periodEnd && input.payDate) {
    const endMs = new Date(`${input.periodEnd.slice(0, 10)}T00:00:00Z`).getTime();
    const payMs = new Date(`${input.payDate.slice(0, 10)}T00:00:00Z`).getTime();
    if (Number.isFinite(endMs) && Number.isFinite(payMs)) {
      const diffDays = Math.floor((payMs - endMs) / 86_400_000);
      if (diffDays > EA_WAGE_PAYMENT_DEADLINE_DAYS) {
        warnings.push({
          code: "late_wage_payment",
          message: `Pay date (${input.payDate.slice(0, 10)}) is ${diffDays} days after period end; EA s.19 requires payment within ${EA_WAGE_PAYMENT_DEADLINE_DAYS} days.`,
        });
      }
    }
  }

  return warnings;
}

/** EA 1955 s.12(2): minimum statutory notice period in weeks by completed years of service. */
export function eaNoticePeriodWeeks(yearsOfService: number): number {
  if (yearsOfService < 2) return 4;
  if (yearsOfService < 5) return 6;
  return 8;
}

/**
 * Employment Act First Schedule / 2022 amendment: overtime, rest-day, public-holiday and
 * termination benefits apply to employees earning RM4,000 or less, or First Schedule manual workers.
 * Source: JTKSM FAQ on the Employment (Amendment) Act 2022.
 */
export const EA_TERMINATION_WAGE_CEILING = 4000;

export function eaCoveredForTerminationBenefit(input: {
  monthlyBasic: number;
  firstScheduleManualWorker?: boolean;
}): boolean {
  if (input.firstScheduleManualWorker) return true;
  return input.monthlyBasic > 0 && input.monthlyBasic <= EA_TERMINATION_WAGE_CEILING;
}

/**
 * Employment (Termination and Lay-Off Benefits) Regulations 1980:
 * minimum days of wages per year of service (<2y: 10, 2-5y: 15, >=5y: 20).
 */
export function eaTerminationBenefitDaysPerYear(yearsOfService: number): number {
  if (yearsOfService < 2) return 10;
  if (yearsOfService < 5) return 15;
  return 20;
}

/**
 * Statutory termination/lay-off benefit amount using ORP (monthlyBasic / 26).
 * Employees with < 12 months continuous service are not eligible (returns RM0).
 */
export function eaTerminationBenefitAmount(input: {
  monthlyBasic: Money;
  yearsOfService: number;
  divisor?: number;
}): Money {
  const divisor = input.divisor ?? 26;
  if (input.yearsOfService < 1 || divisor <= 0) return money(0);
  const daysPerYear = eaTerminationBenefitDaysPerYear(input.yearsOfService);
  return input.monthlyBasic
    .div(divisor)
    .mul(daysPerYear)
    .mul(input.yearsOfService)
    .toDecimalPlaces(2);
}

export type EaTerminationBenefit = {
  /** At least 12 months of continuous service (Regulation 3). */
  eligible: boolean;
  /** Service rounded to the nearest month (Regulation 6(2) pro-rates incomplete years by month). */
  monthsOfService: number;
  daysPerYear: number;
  ordinaryRateOfPay: Money;
  amount: Money;
  noticeWeeks: number;
};

function monthsBetween(start: string, end: string): { completed: number; nearest: number } {
  const [sy, sm, sd] = start.slice(0, 10).split("-").map(Number) as [number, number, number];
  const [ey, em, ed] = end.slice(0, 10).split("-").map(Number) as [number, number, number];
  const completed = Math.max(0, (ey - sy) * 12 + (em - sm) - (ed < sd ? 1 : 0));
  const anchor = new Date(Date.UTC(sy, sm - 1 + completed, sd));
  const leftoverDays = (Date.UTC(ey, em - 1, ed) - anchor.getTime()) / 86_400_000;
  return { completed, nearest: completed + (leftoverDays >= 15 ? 1 : 0) };
}

/**
 * Minimum termination/lay-off benefit for an Employment Act employee whose contract the employer ends:
 * ordinary rate of pay x 10/15/20 days per year of service (by completed years), incomplete years by month.
 */
export function eaTerminationBenefit(input: {
  joinDate: string;
  terminationDate: string;
  monthlyBasic: Money;
  payBasis?: string;
  dailyRate?: Money | null;
  hourlyRate?: Money | null;
  normalHoursPerDay?: number;
  firstScheduleManualWorker?: boolean;
}): EaTerminationBenefit {
  const { completed, nearest } = monthsBetween(input.joinDate, input.terminationDate);
  const ordinaryRateOfPay = (
    input.payBasis === "daily" && input.dailyRate
      ? input.dailyRate
      : input.payBasis === "hourly" && input.hourlyRate
        ? input.hourlyRate.mul(input.normalHoursPerDay ?? 8)
        : input.monthlyBasic.div(26)
  ).toDecimalPlaces(2);
  const completedYears = Math.floor(completed / 12);
  const daysPerYear = eaTerminationBenefitDaysPerYear(completedYears);
  const monthlyEquivalent =
    input.payBasis === "daily" && input.dailyRate
      ? input.dailyRate.mul(26)
      : input.payBasis === "hourly" && input.hourlyRate
        ? input.hourlyRate.mul(input.normalHoursPerDay ?? 8).mul(26)
        : input.monthlyBasic;
  const inScope = eaCoveredForTerminationBenefit({
    monthlyBasic: monthlyEquivalent.toNumber(),
    firstScheduleManualWorker: input.firstScheduleManualWorker,
  });
  const eligible = completed >= 12 && inScope;
  return {
    eligible,
    monthsOfService: nearest,
    daysPerYear,
    ordinaryRateOfPay,
    amount: eligible
      ? ordinaryRateOfPay.mul(daysPerYear).mul(nearest).div(12).toDecimalPlaces(2)
      : money(0),
    noticeWeeks: eaNoticePeriodWeeks(completedYears),
  };
}

export type MalaysiaLabourRegime = "peninsular" | "sabah" | "sarawak";

export function malaysiaLabourRegime(state: string | null | undefined): MalaysiaLabourRegime {
  const value = (state ?? "").toLowerCase();
  if (value.includes("sabah")) return "sabah";
  if (value.includes("sarawak")) return "sarawak";
  return "peninsular";
}

/**
 * Peninsular EA s.60A and Sabah Cap. 67 s.104 cap a week at 45 hours.
 * Sarawak Cap. 76 s.105 caps a week at 48 hours.
 */
export function malaysiaMaxWeeklyHours(state: string | null | undefined): number {
  return malaysiaLabourRegime(state) === "sarawak" ? 48 : EA_MAX_WEEKLY_HOURS;
}

/** Notice under EA s.12, Sabah Cap. 67 s.11 and Sarawak Cap. 76 s.12 is 4 / 6 / 8 weeks. */
export function malaysiaNoticePeriodWeeks(yearsOfService: number, _state?: string | null): number {
  return eaNoticePeriodWeeks(yearsOfService);
}

/**
 * The Employment Act 1955 covers Peninsular Malaysia and Labuan. Sabah and Sarawak have their own Labour
 * Ordinances. Leave floors of 8/12/16 and 14/18/22 with a 60-day sick aggregate match those Ordinances.
 */
export function eaJurisdictionNote(branchName: string, state: string | null | undefined): string | null {
  const regime = malaysiaLabourRegime(state);
  if (regime === "sabah") {
    return `${branchName} is in Sabah: the Sabah Labour Ordinance (Cap. 67) applies. Leave floors match the Ordinance; weekly hours are checked against 45. Overtime, rest-day and public-holiday rates match Cap. 67 ss.103–104C.`;
  }
  if (regime === "sarawak") {
    return `${branchName} is in Sarawak: the Sarawak Labour Ordinance (Cap. 76) applies. Leave floors match the Ordinance; weekly hours are checked against 48. Overtime, rest-day and public-holiday rates match Cap. 76 ss.104–105C.`;
  }
  return null;
}
