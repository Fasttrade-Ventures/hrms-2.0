import {
  clockIntervalToAwardSlices,
  interpretAward,
  loadAwardPack,
  money,
  type AwardEarningLine,
  type AwardWorkSlice,
  type PayrunLine,
} from "@hrms/domain";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { loadHolidayDates } from "@/lib/payroll/feeds/shared";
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
  { code: "overtime", name: "Overtime", sortOrder: 17 },
  { code: "evening_penalty", name: "Evening penalty", sortOrder: 18 },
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
};

export function payrunLinesFromAward(lines: AwardEarningLine[]): PayrunLine[] {
  return lines.map((line) => ({
    code: line.code,
    amount: money(line.amount),
    flags: { ...NO_STATUTORY_FLAGS },
    ordinaryTime: line.ordinaryTime,
    taxable: line.taxable,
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
  "evening_penalty",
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

/** Award lines take the place of the single basic line. Other lines stay. */
export function replaceBasicWithAward(lines: PayrunLine[], awardLines: PayrunLine[]): PayrunLine[] {
  const others = lines
    .filter((line) => line.code !== "BASIC")
    .map((line) => ({ ...line, taxable: !AU_NOT_TAXABLE_CODES.has(line.code) }));
  return [...awardLines, ...others];
}

export function slicesFromSessions(
  sessions: Array<{ clockInAt: string | null; clockOutAt: string | null }>,
  holidayDates: ReadonlySet<string>,
  timeZone?: string,
): AwardWorkSlice[] {
  return sessions.flatMap((session) => {
    if (!session.clockInAt || !session.clockOutAt) return [];
    return clockIntervalToAwardSlices({
      clockInAt: session.clockInAt,
      clockOutAt: session.clockOutAt,
      holidayDates,
      timeZone,
    });
  });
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
    .select("employee_id, clock_in_at, clock_out_at")
    .eq("organization_id", organizationId)
    .gte("work_date", periodStart)
    .lte("work_date", periodEnd)
    .in(
      "employee_id",
      assigned.map((employee) => employee.employeeId),
    );
  if (sessionError) throw new Error(sessionError.message);

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("timezone")
    .eq("id", organizationId)
    .maybeSingle();
  if (organizationError) throw new Error(organizationError.message);
  const timeZone = (organization?.timezone as string | null) ?? undefined;

  const holidays = new Set(await loadHolidayDates(organizationId));
  const sessionsByEmployee = new Map<
    string,
    Array<{ clockInAt: string | null; clockOutAt: string | null }>
  >();
  for (const row of sessions ?? []) {
    const list = sessionsByEmployee.get(row.employee_id) ?? [];
    list.push({ clockInAt: row.clock_in_at, clockOutAt: row.clock_out_at });
    sessionsByEmployee.set(row.employee_id, list);
  }

  for (const employee of assigned) {
    const pack = packById.get(employee.awardPackId as string);
    const name = employee.employeeName ?? "this employee";
    if (!pack) throw new Error(`Award pack for ${name} could not be loaded.`);
    const lines = interpretAward({
      pack,
      classificationCode: employee.classificationCode as string,
      employmentBasis: employmentBasis(employee.employmentBasis, name),
      slices: slicesFromSessions(
        sessionsByEmployee.get(employee.employeeId) ?? [],
        holidays,
        timeZone,
      ),
      paidLeaveHours: [],
      allowanceCodes: [],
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
