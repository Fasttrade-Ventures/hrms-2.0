import { eaJurisdictionNote, eaPublicHolidayIssues, hrdfLevyIssues, malaysiaMaxWeeklyHours } from "@hrms/domain";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { loadOrganizationCountry } from "@/lib/payroll/organization-country";
import { createClient } from "@/lib/supabase/server";

export type StatutoryDataGap = {
  employeeId: string;
  employeeNumber: string | null;
  fullName: string;
  missing: string[];
};

type PrecheckRow = {
  id: string;
  employee_number: string | null;
  full_name: string;
  employee_profiles:
    | {
        date_of_birth: string | null;
        citizenship: string | null;
        ic_number: string | null;
        passport_number?: string | null;
        epf_employee_rate?: number | null;
        lindung_opted_out?: boolean | null;
      }
    | Array<{
        date_of_birth: string | null;
        citizenship: string | null;
        ic_number: string | null;
        passport_number?: string | null;
        epf_employee_rate?: number | null;
        lindung_opted_out?: boolean | null;
      }>
    | null;
  contract_end_date?: string | null;
};

/** Pure check so it can be unit-tested: what a Malaysian payrun needs to compute EPF, SOCSO, EIS and PCB. */
export function statutoryGapsFor(profile: {
  date_of_birth: string | null;
  citizenship: string | null;
  ic_number: string | null;
  passport_number?: string | null;
  contract_end_date?: string | null;
} | null): string[] {
  const missing: string[] = [];
  if (!profile?.date_of_birth) missing.push("Date of birth (EPF age rates, SOCSO category, EIS age limit)");
  if (!profile?.citizenship) missing.push("Citizenship status (EPF schedule, EIS, HRDF)");
  const identity = profile?.citizenship === "foreign" ? profile?.passport_number : profile?.ic_number;
  if (!identity?.trim() && !profile?.ic_number?.trim()) {
    missing.push("IC / passport number (KWSP, PERKESO, LHDN files)");
  }
  if (profile?.date_of_birth && isOverSixty(profile.date_of_birth) && !profile.contract_end_date) {
    missing.push("Contract end / retirement date (CP8D field 6 for staff over 60)");
  }
  return missing;
}

/** Written elections that must be stored before a higher EPF rate or LINDUNG opt-out is used. */
export function electionDocumentGapsFor(input: {
  epfEmployeeRate?: number | null;
  lindungOptedOut?: boolean | null;
  documentTypes: string[];
}): string[] {
  const types = input.documentTypes.map((name) => name.toLowerCase());
  const missing: string[] = [];
  if ((input.epfEmployeeRate ?? 11) > 11 && !types.some((name) => name.includes("kwsp 17a"))) {
    missing.push("KWSP 17A (AHL) form for the higher EPF employee rate");
  }
  if (input.lindungOptedOut && !types.some((name) => name.includes("lindung"))) {
    missing.push("LINDUNG 24 Jam opt-out form");
  }
  return missing;
}

function isOverSixty(dateOfBirth: string, asOf = new Date()): boolean {
  const [year, month, day] = dateOfBirth.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return false;
  const cutoff = new Date(Date.UTC(asOf.getUTCFullYear() - 60, asOf.getUTCMonth(), asOf.getUTCDate()));
  return Date.UTC(year, month - 1, day) <= cutoff.getTime();
}

/** Active employees of a Malaysian organisation whose statutory data is incomplete. */
export async function listStatutoryDataGaps(): Promise<StatutoryDataGap[]> {
  await requireRole("hr_administrator");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();
  if ((await loadOrganizationCountry(supabase, organizationId)) !== "MY") return [];

  const { data, error } = await supabase
    .from("employees")
    .select(
      "id, employee_number, full_name, contract_end_date, employee_profiles(date_of_birth, citizenship, ic_number, passport_number, epf_employee_rate, lindung_opted_out)",
    )
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .order("full_name");
  if (error) throw new Error(error.message);

  const employeeIds = (data ?? []).map((row) => row.id);
  const { data: documents } = employeeIds.length
    ? await supabase
        .from("employee_documents")
        .select("employee_id, document_type")
        .eq("organization_id", organizationId)
        .in("employee_id", employeeIds)
    : { data: [] };
  const docsByEmployee = new Map<string, string[]>();
  for (const doc of documents ?? []) {
    const list = docsByEmployee.get(doc.employee_id) ?? [];
    list.push(String(doc.document_type ?? ""));
    docsByEmployee.set(doc.employee_id, list);
  }

  return ((data ?? []) as PrecheckRow[]).flatMap((row) => {
    const profile = Array.isArray(row.employee_profiles)
      ? (row.employee_profiles[0] ?? null)
      : row.employee_profiles;
    const missing = [
      ...statutoryGapsFor(
        profile
          ? { ...profile, contract_end_date: row.contract_end_date ?? null }
          : { date_of_birth: null, citizenship: null, ic_number: null, contract_end_date: row.contract_end_date ?? null },
      ),
      ...electionDocumentGapsFor({
        epfEmployeeRate: profile?.epf_employee_rate,
        lindungOptedOut: profile?.lindung_opted_out,
        documentTypes: docsByEmployee.get(row.id) ?? [],
      }),
    ];
    return missing.length
      ? [{ employeeId: row.id, employeeNumber: row.employee_number, fullName: row.full_name, missing }]
      : [];
  });
}

/** Branch holiday calendars that fall short of the Employment Act s.60D minimum for the year. */
export async function listPublicHolidayIssues(year: number): Promise<string[]> {
  await requireRole("hr_administrator");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();
  if ((await loadOrganizationCountry(supabase, organizationId)) !== "MY") return [];

  const [{ data: branches }, { data: holidays, error }] = await Promise.all([
    supabase.from("branches").select("id, name").eq("organization_id", organizationId),
    supabase
      .from("holidays")
      .select("holiday_date, name, branch_id")
      .eq("organization_id", organizationId)
      .gte("holiday_date", `${year}-01-01`)
      .lte("holiday_date", `${year}-12-31`),
  ]);
  if (error) throw new Error(error.message);

  return (branches ?? []).flatMap((branch) => {
    const calendar = (holidays ?? [])
      .filter((holiday) => holiday.branch_id === branch.id || holiday.branch_id === null)
      .map((holiday) => ({ holidayDate: String(holiday.holiday_date), name: String(holiday.name ?? "") }));
    return eaPublicHolidayIssues(calendar, year).map((issue) => `${branch.name}: ${issue}`);
  });
}

/**
 * HRD Corp levy settings below the rate required by the organisation's Malaysian headcount, and
 * Sabah/Sarawak branches where the Labour Ordinances apply instead of the Employment Act.
 */
export async function listHrdfIssues(): Promise<string[]> {
  await requireRole("hr_administrator");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();
  if ((await loadOrganizationCountry(supabase, organizationId)) !== "MY") return [];

  const [{ data: employees, error }, { data: branches }, { data: shifts }] = await Promise.all([
    supabase
      .from("employees")
      .select("id, employee_profiles(citizenship)")
      .eq("organization_id", organizationId)
      .eq("status", "active"),
    supabase.from("branches").select("name, state, hrdf_enabled, hrdf_rate").eq("organization_id", organizationId),
    supabase.from("shifts").select("name, start_time, end_time").eq("organization_id", organizationId),
  ]);
  if (error) throw new Error(error.message);

  const malaysians = (employees ?? []).filter((row) => {
    const profile = Array.isArray(row.employee_profiles) ? row.employee_profiles[0] : row.employee_profiles;
    return profile?.citizenship !== "foreign";
  }).length;
  const levyIssues = hrdfLevyIssues(
    malaysians,
    (branches ?? []).map((branch) => ({
      name: String(branch.name),
      hrdfEnabled: Boolean(branch.hrdf_enabled),
      hrdfRate: Number(branch.hrdf_rate ?? 0.01),
    })),
  );
  const jurisdictionNotes = (branches ?? []).flatMap((branch) => {
    const note = eaJurisdictionNote(String(branch.name), branch.state as string | null);
    return note ? [note] : [];
  });
  const weeklyIssues = (shifts ?? []).flatMap((shift) => {
    const branch = branches?.[0];
    const hours = shiftHours(String(shift.start_time ?? ""), String(shift.end_time ?? ""));
    const weekly = hours * 5;
    const cap = malaysiaMaxWeeklyHours(branch?.state as string | null);
    if (weekly > cap) {
      return [`${shift.name}: ${weekly.toFixed(1)} hours across a 5-day week exceeds the ${cap}-hour limit.`];
    }
    return [];
  });
  return [...levyIssues, ...jurisdictionNotes, ...weeklyIssues];
}

function shiftHours(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (![sh, sm, eh, em].every((value) => Number.isFinite(value))) return 0;
  let minutes = (eh ?? 0) * 60 + (em ?? 0) - ((sh ?? 0) * 60 + (sm ?? 0));
  if (minutes <= 0) minutes += 24 * 60;
  return minutes / 60;
}
