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

export type EaStatutoryLeaveKind = "annual" | "sick" | "hospitalisation";

/** Maps an organisation leave type name to the Employment Act entitlement it must satisfy. */
export function eaLeaveKindForName(name: string): EaStatutoryLeaveKind | null {
  const lower = name.toLowerCase();
  if (lower.includes("hospital")) return "hospitalisation";
  if (lower === "annual leave" || lower === "annual") return "annual";
  if (lower.includes("medical") || lower.includes("sick")) return "sick";
  return null;
}

/** Complete months of service, used for the s.60E(1A) pro-rata annual leave of the first year. */
function completedMonths(joinDate: string, asOf: string): number {
  const [jy, jm, jd] = joinDate.slice(0, 10).split("-").map(Number) as [number, number, number];
  const [ay, am, ad] = asOf.slice(0, 10).split("-").map(Number) as [number, number, number];
  const months = (ay - jy) * 12 + (am - jm) - (ad < jd ? 1 : 0);
  return Math.max(0, months);
}

/**
 * Minimum days an Employment Act employee must be given for a leave type:
 * annual 8/12/16 (pro-rated by completed months in the first 12 months, half days rounded up),
 * sick 14/18/22 and hospitalisation 60.
 */
export function eaStatutoryLeaveFloor(kind: EaStatutoryLeaveKind, joinDate: string | null, asOf: string): number {
  if (kind === "hospitalisation") return EA_HOSPITALISATION_AGGREGATE_DAYS;
  const years = joinDate ? eaYearsOfService(joinDate, asOf) : 0;
  if (kind === "sick") return eaSickLeaveMinimum(years);
  if (joinDate && years < 1) {
    const months = Math.min(12, completedMonths(joinDate, asOf));
    return Math.round((eaAnnualLeaveMinimum(0) * months) / 12 + 1e-9);
  }
  return eaAnnualLeaveMinimum(years);
}

/** Configured entitlement lifted to the statutory floor for the leave type (unchanged for other types). */
export function applyEaLeaveFloor(input: {
  leaveTypeName: string;
  configuredDays: number;
  joinDate: string | null;
  asOf: string;
}): number {
  const kind = eaLeaveKindForName(input.leaveTypeName);
  if (!kind) return input.configuredDays;
  return Math.max(input.configuredDays, eaStatutoryLeaveFloor(kind, input.joinDate, input.asOf));
}
