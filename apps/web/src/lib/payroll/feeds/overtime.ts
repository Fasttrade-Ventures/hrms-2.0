import { computeOtPay, money, type Money } from "@hrms/domain";

import type { EmployeePayInput } from "./shared";

type OtRow = { employee_id: string; hours: number; rate_type: string };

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
): Map<string, number> {
  const otByEmployee = new Map<string, number>();
  for (const row of rows) {
    const multiplier = Number(row.rate_type);
    const emp = employees.find((employee) => employee.employeeId === row.employee_id);
    const basic = emp?.monthlyBasic ?? 0;
    const pay = computeOtPay(
      Number(row.hours),
      multiplier,
      money(basic),
      26,
      otHourlyRate(emp, country, standardDayHours),
      standardDayHours,
    ).toNumber();
    otByEmployee.set(row.employee_id, (otByEmployee.get(row.employee_id) ?? 0) + pay);
  }
  return otByEmployee;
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
    .select("employee_id, hours, rate_type")
    .eq("organization_id", organizationId)
    .eq("status", "approved")
    .gte("work_date", periodStart)
    .lte("work_date", periodEnd)
    .in("employee_id", employeeIds);
  if (error) throw new Error(error.message);
  return data ?? [];
}
