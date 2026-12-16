import { checkInBody, checkInIsDue } from "@hrms/domain";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireAuth } from "@/lib/auth/session";
import { requireManagerContext } from "@/lib/manager/context";
import { createClient } from "@/lib/supabase/server";

export const CHECK_IN_INTERVAL_DAYS = 14;

export type CheckInNote = {
  id: string;
  employeeId: string;
  employeeName: string;
  authorEmployeeId: string;
  authorName: string;
  body: string;
  metOn: string;
};

export type DirectReportCheckIn = {
  id: string;
  name: string;
  lastCheckInOn: string | null;
  due: boolean;
};

type NameRow = {
  id: string;
  full_name?: string | null;
  email?: string | null;
};

export function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function displayName(
  row: { full_name?: string | null; email?: string | null } | undefined,
): string {
  const name = row?.full_name?.trim();
  if (name) return name;
  const email = row?.email?.trim();
  if (email) return email;
  return "Employee";
}

async function namesById(organizationId: string, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const names = new Map<string, string>();
  if (unique.length === 0) return names;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, full_name, email")
    .eq("organization_id", organizationId)
    .in("id", unique);
  if (error) throw new Error(error.message);

  for (const row of (data ?? []) as NameRow[]) {
    names.set(row.id, displayName(row));
  }
  return names;
}

async function listNotes(
  organizationId: string,
  employeeIds: string[],
  viewerEmployeeId: string,
): Promise<CheckInNote[]> {
  if (employeeIds.length === 0) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("performance_checkins")
    .select("id, employee_id, author_employee_id, body, met_on")
    .eq("organization_id", organizationId)
    .in("employee_id", employeeIds)
    .order("met_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const names = await namesById(
    organizationId,
    rows.flatMap((row) => [row.employee_id as string, row.author_employee_id as string]),
  );

  return rows.map((row) => {
    const authorEmployeeId = row.author_employee_id as string;
    return {
      id: row.id as string,
      employeeId: row.employee_id as string,
      employeeName: names.get(row.employee_id as string) ?? "Employee",
      authorEmployeeId,
      authorName:
        authorEmployeeId === viewerEmployeeId ? "You" : (names.get(authorEmployeeId) ?? "Employee"),
      body: row.body as string,
      metOn: String(row.met_on).slice(0, 10),
    };
  });
}

async function latestMetOn(
  organizationId: string,
  employeeIds: string[],
): Promise<Map<string, string>> {
  const latest = new Map<string, string>();
  if (employeeIds.length === 0) return latest;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("performance_checkins")
    .select("employee_id, met_on")
    .eq("organization_id", organizationId)
    .in("employee_id", employeeIds)
    .order("met_on", { ascending: false });
  if (error) throw new Error(error.message);

  for (const row of data ?? []) {
    const employeeId = row.employee_id as string;
    if (!latest.has(employeeId)) {
      latest.set(employeeId, String(row.met_on).slice(0, 10));
    }
  }
  return latest;
}

async function insertCheckIn(
  employeeId: string,
  authorEmployeeId: string,
  body: string,
): Promise<void> {
  const organizationId = await requireOrganizationId();
  const note = checkInBody(body);
  const supabase = await createClient();
  const { error } = await supabase.from("performance_checkins").insert({
    organization_id: organizationId,
    employee_id: employeeId,
    author_employee_id: authorEmployeeId,
    body: note,
    met_on: utcToday(),
  });
  if (error) throw new Error(error.message);
}

export async function listMyCheckIns(): Promise<CheckInNote[]> {
  const session = await requireAuth();
  const employeeId = session.membership.employeeId;
  if (!employeeId) throw new Error("No employee record linked to this account.");

  return listNotes(await requireOrganizationId(), [employeeId], employeeId);
}

export async function saveMyCheckIn(body: string): Promise<void> {
  const session = await requireAuth();
  const employeeId = session.membership.employeeId;
  if (!employeeId) throw new Error("No employee record linked to this account.");
  await insertCheckIn(employeeId, employeeId, body);
}

export async function listDirectReportCheckIns(): Promise<{
  reports: DirectReportCheckIn[];
  notes: CheckInNote[];
}> {
  const { employeeId, organizationId } = await requireManagerContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, full_name, email")
    .eq("organization_id", organizationId)
    .eq("manager_employee_id", employeeId)
    .eq("status", "active")
    .order("full_name");
  if (error) throw new Error(error.message);

  const people = (data ?? []) as NameRow[];
  const ids = people.map((person) => person.id);
  const today = utcToday();
  const [latest, notes] = await Promise.all([
    latestMetOn(organizationId, ids),
    listNotes(organizationId, ids, employeeId),
  ]);

  return {
    reports: people.map((person) => {
      const lastCheckInOn = latest.get(person.id) ?? null;
      return {
        id: person.id,
        name: displayName(person),
        lastCheckInOn,
        due: checkInIsDue({
          lastCheckInOn,
          today,
          intervalDays: CHECK_IN_INTERVAL_DAYS,
        }),
      };
    }),
    notes,
  };
}

export async function saveDirectReportCheckIn(employeeId: string, body: string): Promise<void> {
  const { employeeId: managerEmployeeId, organizationId } = await requireManagerContext();
  const targetId = employeeId.trim();
  if (!targetId) throw new Error("Select a direct report.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("id", targetId)
    .eq("manager_employee_id", managerEmployeeId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("You can only record a check-in for a direct report.");

  await insertCheckIn(targetId, managerEmployeeId, body);
}
