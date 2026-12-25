import { buildMyTerminationPay, money, type PayrunLine } from "@hrms/domain";

import { getLeaveBalanceForType } from "@/lib/leave/balance";
import { createClient } from "@/lib/supabase/server";

type TerminationEmployee = {
  employeeId: string;
  joinDate: string;
  lastWorkingDate?: string | null;
  monthlyBasic: number;
  payBasis?: string;
  dailyRate?: number | null;
  hourlyRate?: number | null;
};

function inPeriod(date: string, start: string, end: string): boolean {
  const value = date.slice(0, 10);
  return value >= start.slice(0, 10) && value <= end.slice(0, 10);
}

async function unusedAnnualLeaveDays(
  organizationId: string,
  employeeId: string,
  overrideDays: number | null,
): Promise<number> {
  if (overrideDays != null && Number.isFinite(overrideDays)) return Math.max(0, overrideDays);
  const supabase = await createClient();
  const { data: leaveType } = await supabase
    .from("leave_types")
    .select("id")
    .eq("organization_id", organizationId)
    .ilike("name", "annual leave")
    .maybeSingle();
  if (!leaveType) return 0;
  const balance = await getLeaveBalanceForType(organizationId, employeeId, leaveType.id, supabase);
  return Math.max(0, balance.remainingDays);
}

/** Adds unused leave, notice in lieu and termination benefit when the last working day falls in the period. */
export async function appendMalaysiaTerminationLines(input: {
  organizationId: string;
  periodStart: string;
  periodEnd: string;
  employees: TerminationEmployee[];
  linesByEmployee: Map<string, PayrunLine[]>;
}): Promise<void> {
  const leavers = input.employees.filter(
    (employee) => employee.lastWorkingDate && inPeriod(employee.lastWorkingDate, input.periodStart, input.periodEnd),
  );
  if (leavers.length === 0) return;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select(
      "id, join_date, last_working_date, termination_kind, notice_mode, unused_leave_days, termination_include_benefit, employee_profiles(first_schedule_manual_worker)",
    )
    .eq("organization_id", input.organizationId)
    .in(
      "id",
      leavers.map((employee) => employee.employeeId),
    );
  if (error) throw new Error(error.message);

  const byId = new Map((data ?? []).map((row) => [row.id, row]));

  for (const employee of leavers) {
    const row = byId.get(employee.employeeId);
    if (!row?.last_working_date) continue;
    const profile = Array.isArray(row.employee_profiles) ? row.employee_profiles[0] : row.employee_profiles;
    const unusedLeaveDays = await unusedAnnualLeaveDays(
      input.organizationId,
      employee.employeeId,
      row.unused_leave_days == null ? null : Number(row.unused_leave_days),
    );
    const preview = buildMyTerminationPay({
      joinDate: employee.joinDate,
      lastWorkingDate: String(row.last_working_date),
      monthlyBasic: money(employee.monthlyBasic),
      payBasis: employee.payBasis,
      dailyRate: employee.dailyRate != null ? money(employee.dailyRate) : null,
      hourlyRate: employee.hourlyRate != null ? money(employee.hourlyRate) : null,
      unusedLeaveDays,
      terminationKind: (row.termination_kind as never) ?? null,
      noticeMode: (row.notice_mode as never) ?? "served",
      includeTerminationBenefit: row.termination_include_benefit !== false,
      firstScheduleManualWorker: Boolean(
        (profile as { first_schedule_manual_worker?: boolean } | null)?.first_schedule_manual_worker,
      ),
    });
    if (preview.lines.length === 0) continue;
    const existing = input.linesByEmployee.get(employee.employeeId) ?? [];
    input.linesByEmployee.set(employee.employeeId, [...existing, ...preview.lines]);
  }
}
