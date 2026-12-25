import {
  australianPartDayHolidays,
  clockIntervalToAwardSlices,
  interpretAward,
  loadAwardPack,
  money,
  normalizeAustralianState,
  type AwardEarningLine,
  type AwardWorkSlice,
  type PayrunLine,
} from "@hrms/domain";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

const NO_STATUTORY_FLAGS = {
  isEpf: false,
  isSocso: false,
  isEis: false,
  isPcb: false,
  isHrdf: false,
} as const;

const AWARD_EARNING_COMPONENTS = [
  { code: "ordinary", name: "Ordinary", sortOrder: 15 },
  { code: "casual_loading", name: "Casual loading", sortOrder: 16 },
  { code: "annual_leave", name: "Annual leave", sortOrder: 16 },
  { code: "paid_leave", name: "Paid leave", sortOrder: 16 },
  { code: "leave_loading", name: "Annual leave loading", sortOrder: 16 },
  { code: "overtime", name: "Overtime", sortOrder: 17 },
  { code: "evening_penalty", name: "Evening penalty", sortOrder: 18 },
  { code: "night_penalty", name: "Night penalty", sortOrder: 18 },
  { code: "saturday_penalty", name: "Saturday penalty", sortOrder: 19 },
  { code: "sunday_penalty", name: "Sunday penalty", sortOrder: 20 },
  { code: "public_holiday_penalty", name: "Public holiday penalty", sortOrder: 21 },
  { code: "allowance", name: "Allowance", sortOrder: 22 },
] as const;

export type AwardEmployeeAssignment = {
  employeeId: string;
  employeeName?: string;
  awardPackId: string | null;
  classificationCode: string | null;
  employmentBasis: string | null;
  allowanceCodes?: string[];
};

export function payrunLinesFromAward(lines: AwardEarningLine[]): PayrunLine[] {
  return lines.map((line) => ({
    code: line.code,
    amount: money(line.amount),
    flags: { ...NO_STATUTORY_FLAGS },
    ordinaryTime: line.ordinaryTime,
    taxable: line.taxable,
    hours: line.hours,
    rate: line.rate,
  }));
}

/** Overtime and claims are not ordinary time earnings, so they attract no super guarantee. */
const AU_NOT_ORDINARY_TIME_CODES = new Set(["OT_PAY", "CLAIM_TAXABLE", "CLAIM_REIMB"]);
/** Reimbursed expenses are not income, so no PAYG is withheld from them. */
const AU_NOT_TAXABLE_CODES = new Set(["CLAIM_REIMB"]);

/** Australian employees without a pack keep today's amounts and mark them for later tax. */
export function markStoredRateLines(lines: PayrunLine[]): PayrunLine[] {
  return lines.map((line) => ({
    ...line,
    ordinaryTime: !AU_NOT_ORDINARY_TIME_CODES.has(line.code),
    taxable: !AU_NOT_TAXABLE_CODES.has(line.code),
  }));
}

const AU_ORDINARY_CODES = new Set([
  "BASIC",
  "ordinary",
  "casual_loading",
  "annual_leave",
  "paid_leave",
  "leave_loading",
  "evening_penalty",
  "night_penalty",
  "saturday_penalty",
  "sunday_penalty",
  "public_holiday_penalty",
]);

/**
 * A stored component row has no ordinary-time flag. Ordinary hours, their penalties, casual
 * loading, and the stored basic line count as ordinary time. Allowances stay out of ordinary time here
 * because the component row does not keep the pack's allowance flag.
 */
export function markRecomputedAuLines(lines: PayrunLine[]): PayrunLine[] {
  return lines.map((line) => ({
    ...line,
    ordinaryTime: line.ordinaryTime ?? AU_ORDINARY_CODES.has(line.code),
    taxable: line.taxable ?? !AU_NOT_TAXABLE_CODES.has(line.code),
  }));
}

const ANNUAL_LEAVE_CODE = "nes_annual";

const TIMESHEET_REPLACED_CODES = new Set(["BASIC", "OT_PAY", "DED_UNPAID_LEAVE"]);

/**
 * Award lines take the place of the single basic line. Approved overtime requests and
 * the unpaid-leave deduction are dropped because the award pays from the timesheet, so
 * overtime is already paid and unpaid leave was never paid. Other lines stay.
 */
export function replaceBasicWithAward(lines: PayrunLine[], awardLines: PayrunLine[]): PayrunLine[] {
  const others = lines
    .filter((line) => !TIMESHEET_REPLACED_CODES.has(line.code))
    .map((line) => ({ ...line, taxable: !AU_NOT_TAXABLE_CODES.has(line.code) }));
  return [...awardLines, ...others];
}

export function slicesFromSessions(
  sessions: Array<{ clockInAt: string | null; clockOutAt: string | null }>,
  holidayDates: ReadonlySet<string>,
  timeZone?: string,
  partHolidayFrom?: ReadonlyMap<string, number>,
): AwardWorkSlice[] {
  return sessions.flatMap((session) => {
    if (!session.clockInAt || !session.clockOutAt) return [];
    return clockIntervalToAwardSlices({
      clockInAt: session.clockInAt,
      clockOutAt: session.clockOutAt,
      holidayDates,
      partHolidayFrom,
      timeZone,
    });
  });
}

function isoDates(from: string, to: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cursor <= end) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function isWeekday(isoDate: string): boolean {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  return day !== 0 && day !== 6;
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const USUAL_PATTERN_WEEKS = 4;
const USUAL_PATTERN_MIN_WEEKS = 3;

/**
 * Hours an employee would ordinarily have worked on each day: the rostered shift when there is
 * one, otherwise the same weekday's hours when they worked it in at least three of the four
 * weeks before.
 */
export function usualWorkHours(input: {
  dates: Iterable<string>;
  rosteredHoursByDate: ReadonlyMap<string, number>;
  workedHoursByDate: ReadonlyMap<string, number>;
}): Map<string, number> {
  const result = new Map<string, number>();
  for (const date of input.dates) {
    const rostered = input.rosteredHoursByDate.get(date);
    if (rostered && rostered > 0) {
      result.set(date, rostered);
      continue;
    }
    const prior = Array.from({ length: USUAL_PATTERN_WEEKS }, (_, index) =>
      input.workedHoursByDate.get(addDays(date, -7 * (index + 1))),
    ).filter((hours): hours is number => hours !== undefined && hours > 0);
    if (prior.length >= USUAL_PATTERN_MIN_WEEKS) result.set(date, prior[0] as number);
  }
  return result;
}

/**
 * Ordinary hours paid without a timesheet: approved paid leave on weekdays and unworked public
 * holidays on a day the employee would ordinarily work. Part-time staff are paid their usual
 * hours from `usualWorkHours`. Full-time staff are paid a standard day, on weekdays unless their
 * usual pattern includes weekend work, in which case on their usual days. Casuals get neither.
 */
export function awardPaidLeaveHours(input: {
  periodStart: string;
  periodEnd: string;
  employmentBasis: "full_time" | "part_time" | "casual";
  standardDayHours: number;
  holidayDates: ReadonlySet<string>;
  workedDates: ReadonlySet<string>;
  leave: Array<{ startDate: string; endDate: string; halfDay: boolean; annual?: boolean }>;
  usualHours?: ReadonlyMap<string, number>;
}): Array<{ hours: number; kind: "leave" | "annual_leave" | "public_holiday" }> {
  if (input.employmentBasis === "casual") return [];
  const paid: Array<{ hours: number; kind: "leave" | "annual_leave" | "public_holiday" }> = [];
  const leaveDates = new Set<string>();
  for (const request of input.leave) {
    const from = request.startDate > input.periodStart ? request.startDate : input.periodStart;
    const to = request.endDate < input.periodEnd ? request.endDate : input.periodEnd;
    for (const date of isoDates(from, to)) {
      if (input.holidayDates.has(date) || leaveDates.has(date)) continue;
      const usual = input.usualHours?.get(date);
      if (!isWeekday(date) && !usual) continue;
      leaveDates.add(date);
      const dayHours = usual ?? input.standardDayHours;
      paid.push({
        hours: request.halfDay ? dayHours / 2 : dayHours,
        kind: request.annual ? "annual_leave" : "leave",
      });
    }
  }
  const usualDates = [...(input.usualHours?.keys() ?? [])];
  const worksWeekends = usualDates.some((date) => !isWeekday(date));
  for (const date of isoDates(input.periodStart, input.periodEnd)) {
    if (!input.holidayDates.has(date) || input.workedDates.has(date)) continue;
    const hours =
      input.employmentBasis === "full_time"
        ? (worksWeekends ? input.usualHours?.has(date) : isWeekday(date))
          ? input.standardDayHours
          : undefined
        : input.usualHours?.get(date);
    if (hours) paid.push({ hours, kind: "public_holiday" });
  }
  return paid;
}

/**
 * Hospitality cl 35.3: if a full-time employee's rostered day off falls on a public holiday,
 * the employer must pay an extra day, give a substitute day, or add a day of annual leave.
 * Hirix pays the extra ordinary day.
 */
export function hospitalityRosteredDayOffHolidayHours(input: {
  packId: string;
  employmentBasis: "full_time" | "part_time" | "casual";
  periodStart: string;
  periodEnd: string;
  standardDayHours: number;
  holidayDates: ReadonlySet<string>;
  workedDates: ReadonlySet<string>;
  usualHours?: ReadonlyMap<string, number>;
}): Array<{ hours: number; kind: "public_holiday" }> {
  if (input.packId !== "MA000009" || input.employmentBasis !== "full_time") return [];
  const extra: Array<{ hours: number; kind: "public_holiday" }> = [];
  const usualDates = [...(input.usualHours?.keys() ?? [])];
  const worksWeekends = usualDates.some((date) => !isWeekday(date));
  for (const date of isoDates(input.periodStart, input.periodEnd)) {
    if (!input.holidayDates.has(date) || input.workedDates.has(date)) continue;
    const wouldWork = worksWeekends ? Boolean(input.usualHours?.has(date)) : isWeekday(date);
    if (!wouldWork) extra.push({ hours: input.standardDayHours, kind: "public_holiday" });
  }
  return extra;
}

function employmentBasis(
  value: string | null,
  employeeName: string,
): "full_time" | "part_time" | "casual" {
  if (value === "full_time" || value === "part_time" || value === "casual") return value;
  throw new Error(`Set an employment basis for ${employeeName} before paying from an award pack.`);
}

export async function loadAwardLinesByEmployee(
  supabase: ServerClient,
  organizationId: string,
  periodStart: string,
  periodEnd: string,
  employees: AwardEmployeeAssignment[],
): Promise<Map<string, AwardEarningLine[]>> {
  const assigned = employees.filter(
    (employee) => employee.awardPackId && employee.classificationCode,
  );
  const result = new Map<string, AwardEarningLine[]>();
  if (assigned.length === 0) return result;

  const packIds = [...new Set(assigned.map((employee) => employee.awardPackId as string))];
  const { data: packs, error: packError } = await supabase
    .from("award_packs")
    .select("id, payload")
    .eq("organization_id", organizationId)
    .in("id", packIds);
  if (packError) throw new Error(packError.message);
  const packById = new Map(
    (packs ?? []).map((row) => [row.id as string, loadAwardPack(row.payload)]),
  );

  const { data: sessions, error: sessionError } = await supabase
    .from("attendance_records")
    .select("employee_id, work_date, clock_in_at, clock_out_at")
    .eq("organization_id", organizationId)
    .gte("work_date", addDays(periodStart, -7 * USUAL_PATTERN_WEEKS))
    .lte("work_date", periodEnd)
    .in(
      "employee_id",
      assigned.map((employee) => employee.employeeId),
    );
  if (sessionError) throw new Error(sessionError.message);

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("timezone, standard_day_hours")
    .eq("id", organizationId)
    .maybeSingle();
  if (organizationError) throw new Error(organizationError.message);
  const timeZone = (organization?.timezone as string | null) ?? undefined;
  const standardDayHours = Number(organization?.standard_day_hours ?? 7.6);

  const { data: leaveRows, error: leaveError } = await supabase
    .from("leave_requests")
    .select("employee_id, start_date, end_date, half_day, leave_types(code, is_unpaid)")
    .eq("organization_id", organizationId)
    .eq("status", "approved")
    .lte("start_date", periodEnd)
    .gte("end_date", periodStart)
    .in(
      "employee_id",
      assigned.map((employee) => employee.employeeId),
    );
  if (leaveError) throw new Error(leaveError.message);
  const leaveByEmployee = new Map<
    string,
    Array<{ startDate: string; endDate: string; halfDay: boolean; annual: boolean }>
  >();
  for (const row of leaveRows ?? []) {
    const leaveType = (Array.isArray(row.leave_types) ? row.leave_types[0] : row.leave_types) as {
      code?: string | null;
      is_unpaid?: boolean;
    } | null;
    if (leaveType?.is_unpaid) continue;
    const list = leaveByEmployee.get(row.employee_id) ?? [];
    list.push({
      startDate: row.start_date,
      endDate: row.end_date,
      halfDay: Boolean(row.half_day),
      annual: leaveType?.code === ANNUAL_LEAVE_CODE,
    });
    leaveByEmployee.set(row.employee_id, list);
  }

  const { data: employeeRows, error: employeeError } = await supabase
    .from("employees")
    .select("id, branch_id, branches(state)")
    .eq("organization_id", organizationId)
    .in(
      "id",
      assigned.map((employee) => employee.employeeId),
    );
  if (employeeError) throw new Error(employeeError.message);
  const branchByEmployee = new Map(
    (employeeRows ?? []).map((row) => {
      const branch = (Array.isArray(row.branches) ? row.branches[0] : row.branches) as {
        state?: string | null;
      } | null;
      return [
        row.id as string,
        { branchId: row.branch_id as string | null, state: branch?.state ?? null },
      ];
    }),
  );

  const { data: holidayRows, error: holidayError } = await supabase
    .from("holidays")
    .select("holiday_date, branch_id")
    .eq("organization_id", organizationId)
    .gte("holiday_date", periodStart)
    .lte("holiday_date", periodEnd);
  if (holidayError) throw new Error(holidayError.message);
  const sessionsByEmployee = new Map<
    string,
    Array<{ clockInAt: string | null; clockOutAt: string | null }>
  >();
  const workedHoursByEmployee = new Map<string, Map<string, number>>();
  for (const row of sessions ?? []) {
    if (row.clock_in_at && row.clock_out_at) {
      const hours =
        (new Date(row.clock_out_at).getTime() - new Date(row.clock_in_at).getTime()) / 3_600_000;
      const byDate = workedHoursByEmployee.get(row.employee_id) ?? new Map<string, number>();
      byDate.set(row.work_date, (byDate.get(row.work_date) ?? 0) + Math.max(0, hours));
      workedHoursByEmployee.set(row.employee_id, byDate);
    }
    if (row.work_date < periodStart) continue;
    const list = sessionsByEmployee.get(row.employee_id) ?? [];
    list.push({ clockInAt: row.clock_in_at, clockOutAt: row.clock_out_at });
    sessionsByEmployee.set(row.employee_id, list);
  }

  const permanentIds = assigned
    .filter((employee) => employee.employmentBasis !== "casual")
    .map((employee) => employee.employeeId);
  const rosteredHoursByEmployee = new Map<string, Map<string, number>>();
  if (permanentIds.length > 0) {
    const { data: rosterRows, error: rosterError } = await supabase
      .from("roster_entries")
      .select("employee_id, work_date, shifts(start_time, end_time)")
      .eq("organization_id", organizationId)
      .gte("work_date", periodStart)
      .lte("work_date", periodEnd)
      .in("employee_id", permanentIds);
    if (rosterError) throw new Error(rosterError.message);
    for (const row of rosterRows ?? []) {
      const shift = (Array.isArray(row.shifts) ? row.shifts[0] : row.shifts) as {
        start_time?: string;
        end_time?: string;
      } | null;
      if (!shift?.start_time || !shift.end_time) continue;
      const minutes = (value: string) => {
        const [hour, minute] = value.split(":").map(Number);
        return (hour ?? 0) * 60 + (minute ?? 0);
      };
      let length = minutes(shift.end_time) - minutes(shift.start_time);
      if (length <= 0) length += 24 * 60;
      const byDate = rosteredHoursByEmployee.get(row.employee_id) ?? new Map<string, number>();
      byDate.set(row.work_date, length / 60);
      rosteredHoursByEmployee.set(row.employee_id, byDate);
    }
  }

  const periodYears = [
    ...new Set([Number(periodStart.slice(0, 4)), Number(periodEnd.slice(0, 4))]),
  ];
  for (const employee of assigned) {
    const pack = packById.get(employee.awardPackId as string);
    const name = employee.employeeName ?? "this employee";
    if (!pack) throw new Error(`Award pack for ${name} could not be loaded.`);
    const basis = employmentBasis(employee.employmentBasis, name);
    const branch = branchByEmployee.get(employee.employeeId);
    const holidays = new Set(
      (holidayRows ?? [])
        .filter((row) => !row.branch_id || row.branch_id === branch?.branchId)
        .map((row) => row.holiday_date as string),
    );
    const state = normalizeAustralianState(branch?.state);
    const partHolidayFrom = new Map(
      (state ? periodYears.flatMap((year) => australianPartDayHolidays(state, year)) : []).map(
        (row) => [row.holidayDate, row.fromMinutes],
      ),
    );
    const slices = slicesFromSessions(
      sessionsByEmployee.get(employee.employeeId) ?? [],
      holidays,
      timeZone,
      partHolidayFrom,
    );
    const lines = interpretAward({
      pack,
      classificationCode: employee.classificationCode as string,
      employmentBasis: basis,
      slices,
      paidLeaveHours: [
        ...awardPaidLeaveHours({
          periodStart,
          periodEnd,
          employmentBasis: basis,
          standardDayHours,
          holidayDates: holidays,
          workedDates: new Set(slices.map((slice) => slice.date)),
          leave: leaveByEmployee.get(employee.employeeId) ?? [],
          usualHours:
            basis === "casual"
              ? undefined
              : usualWorkHours({
                  dates: isoDates(addDays(periodStart, -7), addDays(periodEnd, 7)),
                  rosteredHoursByDate: rosteredHoursByEmployee.get(employee.employeeId) ?? new Map(),
                  workedHoursByDate: workedHoursByEmployee.get(employee.employeeId) ?? new Map(),
                }),
        }),
        ...hospitalityRosteredDayOffHolidayHours({
          packId: pack.id,
          employmentBasis: basis,
          periodStart,
          periodEnd,
          standardDayHours,
          holidayDates: holidays,
          workedDates: new Set(slices.map((slice) => slice.date)),
          usualHours:
            basis === "casual"
              ? undefined
              : usualWorkHours({
                  dates: isoDates(periodStart, periodEnd),
                  rosteredHoursByDate: rosteredHoursByEmployee.get(employee.employeeId) ?? new Map(),
                  workedHoursByDate: workedHoursByEmployee.get(employee.employeeId) ?? new Map(),
                }),
        }),
      ],
      allowanceCodes: employee.allowanceCodes ?? [],
    });
    result.set(employee.employeeId, lines);
  }

  return result;
}

export async function ensureAwardEarningComponents(
  supabase: ServerClient,
  organizationId: string,
  componentIdByCode: Map<string, string>,
): Promise<void> {
  const missing = AWARD_EARNING_COMPONENTS.filter(
    (component) => !componentIdByCode.has(component.code),
  );
  if (missing.length === 0) return;

  const { data, error } = await supabase
    .from("payroll_components")
    .insert(
      missing.map((component) => ({
        organization_id: organizationId,
        code: component.code,
        name: component.name,
        component_type: "earning",
        is_epf: false,
        is_socso: false,
        is_eis: false,
        is_pcb: false,
        is_hrdf: false,
        is_system: true,
        is_active: true,
        sort_order: component.sortOrder,
      })),
    )
    .select("id, code");
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    componentIdByCode.set(row.code, row.id);
  }
}

export async function listAwardPackOptions(): Promise<Array<{ id: string; name: string }>> {
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("award_packs")
    .select("id, name")
    .eq("organization_id", organizationId)
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ id: row.id as string, name: row.name as string }));
}

export async function lookupAwardPackName(
  supabase: ServerClient,
  packId: string | null | undefined,
): Promise<string | null> {
  if (!packId) return null;
  const { data, error } = await supabase
    .from("award_packs")
    .select("name")
    .eq("id", packId)
    .maybeSingle();
  if (error) return null;
  return (data?.name as string | undefined) ?? null;
}
