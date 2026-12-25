import {
  computeOtPay,
  EA_OVERTIME_WAGE_CEILING,
  eaOvertimePay,
  money,
  type EaDayType,
  type Money,
  type WeekendMode,
} from "@hrms/domain";

import type { EmployeePayInput } from "./shared";

type OtRow = { employee_id: string; hours: number; rate_type: string; work_date?: string | null };

export type MyOvertimeCalendar = {
  holidays: string[];
  weekendModeByEmployee: Map<string, WeekendMode>;
};

const REST_DAYS: Record<WeekendMode, number[]> = { sat_sun: [0, 6], fri_sat: [5, 6], sun_only: [0] };

export function eaDayTypeFor(workDate: string, weekendMode: WeekendMode, holidays: Set<string>): EaDayType {
  if (holidays.has(workDate.slice(0, 10))) return "public_holiday";
  const day = new Date(`${workDate.slice(0, 10)}T00:00:00Z`).getUTCDay();
  return REST_DAYS[weekendMode].includes(day) ? "rest_day" : "normal";
}

/** Ordinary hours in an Australian full-time week (NES maximum weekly hours). */
const AU_WEEKLY_HOURS = 38;

function otHourlyRate(
  employee: EmployeePayInput | undefined,
  country: "MY" | "AU",
  standardDayHours: number,
): Money | null {
  if (employee?.otHourlyRate != null && employee.otHourlyRate > 0) return money(employee.otHourlyRate);
  if (!employee) return null;
  const hasHourlyRate = employee.hourlyRate != null && employee.hourlyRate > 0;
  if (country === "AU") {
    if (hasHourlyRate) return money(employee.hourlyRate as number);
    return money(employee.monthlyBasic).mul(12).div(52).div(AU_WEEKLY_HOURS);
  }
  if (employee.payBasis === "hourly" && hasHourlyRate) return money(employee.hourlyRate as number);
  if (employee.payBasis === "daily" && employee.dailyRate != null && employee.dailyRate > 0) {
    return money(employee.dailyRate).div(standardDayHours);
  }
  return null;
}

export function aggregateOtPayByEmployee(
  rows: OtRow[],
  employees: EmployeePayInput[],
  country: "MY" | "AU" = "MY",
  standardDayHours = 8,
  myCalendar?: MyOvertimeCalendar,
): Map<string, number> {
  const otByEmployee = new Map<string, number>();
  const holidays = new Set(myCalendar?.holidays ?? []);
  for (const row of rows) {
    const multiplier = Number(row.rate_type);
    const emp = employees.find((employee) => employee.employeeId === row.employee_id);
    const basic = emp?.monthlyBasic ?? 0;
    let pay = computeOtPay(
      Number(row.hours),
      multiplier,
      money(basic),
      26,
      otHourlyRate(emp, country, standardDayHours),
      standardDayHours,
    );
    if (
      country === "MY" &&
      emp &&
      (basic <= EA_OVERTIME_WAGE_CEILING || emp.firstScheduleManualWorker)
    ) {
      const dayType =
        myCalendar && row.work_date
          ? eaDayTypeFor(row.work_date, myCalendar.weekendModeByEmployee.get(row.employee_id) ?? "sat_sun", holidays)
          : "normal";
      const statutory = eaOvertimePay({
        dayType,
        hours: Number(row.hours),
        monthlyBasic: money(basic),
        normalHoursPerDay: standardDayHours,
        payBasis: emp.payBasis,
        hourlyRate: emp.hourlyRate ? money(emp.hourlyRate) : null,
        dailyRate: emp.dailyRate ? money(emp.dailyRate) : null,
      });
      if (statutory.gt(pay)) pay = statutory;
    }
    otByEmployee.set(row.employee_id, (otByEmployee.get(row.employee_id) ?? 0) + pay.toNumber());
  }
  return otByEmployee;
}

/** Approved overtime hours per employee in the period (Employment Act 104-hour monthly limit). */
export function otHoursByEmployee(rows: OtRow[]): Map<string, number> {
  const hours = new Map<string, number>();
  for (const row of rows) hours.set(row.employee_id, (hours.get(row.employee_id) ?? 0) + Number(row.hours));
  return hours;
}

export async function fetchApprovedOtForPeriod(
  supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>,
  organizationId: string,
  periodStart: string,
  periodEnd: string,
  employeeIds: string[],
) {
  if (employeeIds.length === 0) return [];
  const { data, error } = await supabase
    .from("overtime_requests")
    .select("employee_id, hours, rate_type, work_date")
    .eq("organization_id", organizationId)
    .eq("status", "approved")
    .gte("work_date", periodStart)
    .lte("work_date", periodEnd)
    .in("employee_id", employeeIds);
  if (error) throw new Error(error.message);
  return data ?? [];
}
