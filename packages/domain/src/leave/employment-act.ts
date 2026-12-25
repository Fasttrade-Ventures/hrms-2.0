/**
 * Peninsular Malaysia Employment Act 1955 (as amended 2022) statutory leave minimums.
 * - s.60E(1): Annual leave (8 / 12 / 16 days by years of service)
 * - s.60F(1): Outpatient sick leave (14 / 18 / 22 days) & 60-day aggregate hospitalisation cap
 * - s.37: Maternity leave (98 consecutive days)
 * - s.60FA: Paternity leave (7 consecutive days)
 */

export const EA_MATERNITY_LEAVE_DAYS = 98;
export const EA_PATERNITY_LEAVE_DAYS = 7;
export const EA_HOSPITALISATION_AGGREGATE_DAYS = 60;

/** Complete years of continuous service from joinDate (YYYY-MM-DD) to asOf (YYYY-MM-DD). */
export function eaYearsOfService(joinDate: string, asOf: string): number {
  const start = new Date(`${joinDate.slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${asOf.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;
  let years = end.getUTCFullYear() - start.getUTCFullYear();
  const monthDiff = end.getUTCMonth() - start.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && end.getUTCDate() < start.getUTCDate())) {
    years -= 1;
  }
  return Math.max(0, years);
}

/** EA 1955 s.60E(1) minimum paid annual leave days by completed years of service. */
export function eaAnnualLeaveMinimum(yearsOfService: number): number {
  if (yearsOfService < 2) return 8;
  if (yearsOfService < 5) return 12;
  return 16;
}

/** EA 1955 s.60F(1) minimum paid outpatient sick leave days by completed years of service. */
export function eaSickLeaveMinimum(yearsOfService: number): number {
  if (yearsOfService < 2) return 14;
  if (yearsOfService < 5) return 18;
  return 22;
}

/**
 * EA 1955 s.60F(1)(bb): hospitalisation leave is capped at 60 days per calendar year
 * in aggregate, inclusive of outpatient sick leave taken in that year.
 */
export function eaHospitalisationRemainingDays(input: {
  usedSickDays: number;
  usedHospitalisationDays: number;
  pendingSickDays?: number;
  pendingHospitalisationDays?: number;
}): number {
  const total =
    Math.max(0, input.usedSickDays) +
    Math.max(0, input.usedHospitalisationDays) +
    Math.max(0, input.pendingSickDays ?? 0) +
    Math.max(0, input.pendingHospitalisationDays ?? 0);
  return Math.max(0, EA_HOSPITALISATION_AGGREGATE_DAYS - total);
}
