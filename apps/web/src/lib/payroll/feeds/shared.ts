import { createClient } from "@/lib/supabase/server";

import type { ComponentFlags, WeekendMode } from "@hrms/domain";

export const EARNING_FLAGS: ComponentFlags = {
  isEpf: true,
  isSocso: true,
  isEis: true,
  isPcb: true,
  isHrdf: true,
};

/** Overtime is not EPF wages (EPF Act s.2) nor HRD levy wages, but is SOCSO/EIS wages and taxable. */
export const MY_OVERTIME_FLAGS: ComponentFlags = {
  isEpf: false,
  isSocso: true,
  isEis: true,
  isPcb: true,
  isHrdf: false,
};

export const REIMB_FLAGS: ComponentFlags = {
  isEpf: false,
  isSocso: false,
  isEis: false,
  isPcb: false,
  isHrdf: false,
};

export const DEDUCTION_FLAGS: ComponentFlags = {
  isEpf: false,
  isSocso: false,
  isEis: false,
  isPcb: false,
  isHrdf: false,
};

export type EmployeePayInput = {
  employeeId: string;
  joinDate: string;
  /** Malaysia: last day of service, prorated by calendar days. */
  lastWorkingDate?: string | null;
  monthlyBasic: number;
  payBasis?: string;
  hourlyRate?: number | null;
  dailyRate?: number | null;
  otHourlyRate?: number | null;
  /** Malaysia: branch rest days, to price rest-day overtime. */
  weekendMode?: WeekendMode;
  firstScheduleManualWorker?: boolean;
};

export async function loadHolidayDates(organizationId: string): Promise<string[]> {
  const supabase = await createClient();
  const [{ data }, { data: org }] = await Promise.all([
    supabase.from("holidays").select("holiday_date").eq("organization_id", organizationId),
    supabase.from("organizations").select("country").eq("id", organizationId).maybeSingle(),
  ]);
  const dates = (data ?? []).map((row) => row.holiday_date as string);
  // Malaysia: if a PH falls on Sunday (KL/Selangor sat_sun), include Monday replacement
  // even when the source calendar omitted it.
  if ((org?.country ?? "MY") === "MY") {
    const { expandMalaysiaReplacementHolidayDates } = await import("@hrms/domain");
    return [
      ...new Set([
        ...expandMalaysiaReplacementHolidayDates(dates, "sat_sun"),
        ...expandMalaysiaReplacementHolidayDates(dates, "fri_sat"),
        ...expandMalaysiaReplacementHolidayDates(dates, "sun_only"),
      ]),
    ].sort();
  }
  return dates;
}
