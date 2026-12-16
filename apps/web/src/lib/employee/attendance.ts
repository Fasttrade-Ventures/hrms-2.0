import {
  isClockInLate,
  isOvernightShift,
  getPreviousDateString,
  getShiftEndTimestamp,
  resolveEmployeeShift,
  resolveEmployeeShiftsBatch,
  type EmployeeShift,
} from "@/lib/attendance/shift";
import { DEFAULT_ORG_TIMEZONE, orgLocalDateString } from "@/lib/datetime/org-timezone";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { getEmployeeAttendanceContext } from "@/lib/employee/attendance-context";
import { validateGeofenceClockIn } from "@/lib/attendance/geofence";
import { createClient } from "@/lib/supabase/server";

export type TodayAttendance = {
  id: string;
  workDate: string;
  clockInAt: string | null;
  clockOutAt: string | null;
  status: string | null;
  isAutoClockOut?: boolean;
  sessions: {
    id: string;
    session: number;
    clockInAt: string | null;
    clockOutAt: string | null;
    status: string | null;
    isAutoClockOut?: boolean;
    selfieFileId?: string | null;
  }[];
  accumulatedSeconds: number;
};

function formatAttendanceRecords(
  rows: {
    id: string;
    work_date: string;
    session: number;
    clock_in_at: string | null;
    clock_out_at: string | null;
    status: string | null;
    is_auto_clock_out?: boolean | null;
    selfie_file_id?: string | null;
  }[],
  workDate: string,
): TodayAttendance | null {
  if (!rows || rows.length === 0) return null;

  const sessions = rows.map((item) => ({
    id: item.id,
    session: Number(item.session),
    clockInAt: item.clock_in_at,
    clockOutAt: item.clock_out_at,
    status: item.status,
    isAutoClockOut: Boolean(item.is_auto_clock_out),
    selfieFileId: item.selfie_file_id ?? null,
  }));

  const activeSession = sessions.find((s) => s.clockOutAt === null);

  // Calculate accumulated seconds of completed sessions
  let accumulatedSeconds = 0;
  sessions.forEach((s) => {
    if (s.clockInAt && s.clockOutAt) {
      accumulatedSeconds += Math.floor(
        (new Date(s.clockOutAt).getTime() - new Date(s.clockInAt).getTime()) / 1000,
      );
    }
  });

  const firstSession = sessions[0];
  if (!firstSession) return null;

  // Determine standard clockInAt and clockOutAt values
  const clockInAt = activeSession ? activeSession.clockInAt : (firstSession.clockInAt ?? null);
  const clockOutAt = activeSession ? null : (sessions[sessions.length - 1]?.clockOutAt ?? null);
  const lastSession = sessions[sessions.length - 1];

  return {
    id: activeSession?.id ?? firstSession.id,
    workDate: rows[0]?.work_date ?? workDate,
    clockInAt,
    clockOutAt,
    status: activeSession?.status ?? firstSession.status ?? null,
    isAutoClockOut: Boolean(activeSession ? activeSession.isAutoClockOut : lastSession?.isAutoClockOut),
    sessions,
    accumulatedSeconds,
  };
}

export async function getClockInSelfieRequired(organizationId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organizations")
    .select("require_clock_in_selfie")
    .eq("id", organizationId)
    .maybeSingle();
  return Boolean(data?.require_clock_in_selfie);
}

export async function getTodayAttendance(targetWorkDate?: string): Promise<TodayAttendance | null> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();

  if (targetWorkDate) {
    const { data, error } = await supabase
      .from("attendance_records")
      .select("id, work_date, session, clock_in_at, clock_out_at, status, is_auto_clock_out, selfie_file_id")
      .eq("organization_id", organizationId)
      .eq("employee_id", employeeId)
      .eq("work_date", targetWorkDate)
      .order("session", { ascending: true });

    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return null;
    return formatAttendanceRecords(data, targetWorkDate);
  }

  const todayDate = orgLocalDateString();
  const yesterdayDate = getPreviousDateString(todayDate);

  const { data, error } = await supabase
    .from("attendance_records")
    .select("id, work_date, session, clock_in_at, clock_out_at, status, is_auto_clock_out, selfie_file_id")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .in("work_date", [yesterdayDate, todayDate])
    .order("work_date", { ascending: false })
    .order("session", { ascending: true });

  if (error) throw new Error(error.message);

  const todayRows = (data ?? []).filter((r) => r.work_date === todayDate);
  const yesterdayRows = (data ?? []).filter((r) => r.work_date === yesterdayDate);

  // 1. If today has an active open session, that's current
  const todayActive = todayRows.find((r) => r.clock_out_at === null);
  if (todayActive) {
    return formatAttendanceRecords(todayRows, todayDate);
  }

  // 2. If yesterday has an active open session (overnight shift in progress across midnight),
  // return yesterday's attendance as active
  const yesterdayActive = yesterdayRows.find((r) => r.clock_out_at === null);
  if (yesterdayActive) {
    return formatAttendanceRecords(yesterdayRows, yesterdayDate);
  }

  // 3. If today already has completed sessions, return today
  if (todayRows.length > 0) {
    return formatAttendanceRecords(todayRows, todayDate);
  }

  // 4. If yesterday has records (completed or auto-closed), check if yesterday had an overnight shift
  // and current time is still within that shift window
  if (yesterdayRows.length > 0) {
    const yesterdayShift = await resolveEmployeeShift(supabase, organizationId, employeeId, yesterdayDate);
    if (yesterdayShift && isOvernightShift(yesterdayShift)) {
      const nowFormatter = new Intl.DateTimeFormat("en-US", {
        timeZone: DEFAULT_ORG_TIMEZONE,
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
      });
      const nowTimeHHMM = nowFormatter.format(new Date());
      if (nowTimeHHMM < yesterdayShift.endTime) {
        return formatAttendanceRecords(yesterdayRows, yesterdayDate);
      }
    }
  }

  return null;
}

export async function clockIn(input?: {
  latitude?: number | null;
  longitude?: number | null;
  ipAddress?: string | null;
  selfieFileId?: string | null;
}): Promise<TodayAttendance> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const { geofence } = await getEmployeeAttendanceContext();
  const validation = validateGeofenceClockIn({
    geofence,
    latitude: input?.latitude,
    longitude: input?.longitude,
  });

  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const supabase = await createClient();
  const todayDate = orgLocalDateString();
  const yesterdayDate = getPreviousDateString(todayDate);
  const now = new Date().toISOString();

  // Auto-close any unclosed stale sessions from past dates whose shift has ended
  const { data: pastUnclosed } = await supabase
    .from("attendance_records")
    .select("id, work_date, clock_in_at")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .lt("work_date", todayDate)
    .is("clock_out_at", null);

  for (const past of pastUnclosed ?? []) {
    const pastShift = await resolveEmployeeShift(supabase, organizationId, employeeId, past.work_date);
    const pastShiftEnd = getShiftEndTimestamp({
      workDate: past.work_date,
      shift: pastShift,
      timeZone: DEFAULT_ORG_TIMEZONE,
    });
    if (now >= pastShiftEnd) {
      let targetClockOut = pastShiftEnd;
      if (past.clock_in_at && pastShiftEnd < past.clock_in_at) {
        targetClockOut = past.clock_in_at;
      }
      await supabase
        .from("attendance_records")
        .update({
          clock_out_at: targetClockOut,
          is_auto_clock_out: true,
        })
        .eq("id", past.id)
        .is("clock_out_at", null);
    }
  }

  const existing = await getTodayAttendance();

  // If there is currently an active session, they cannot clock in again.
  const hasActiveSession = existing?.sessions.some((s) => s.clockOutAt === null);
  if (hasActiveSession) {
    throw new Error("You are already clocked in. Please clock out first.");
  }

  // Determine target work date: check if this clock-in falls within yesterday's overnight shift
  let targetWorkDate = todayDate;
  let targetShift = await resolveEmployeeShift(supabase, organizationId, employeeId, todayDate);

  const yesterdayShift = await resolveEmployeeShift(supabase, organizationId, employeeId, yesterdayDate);
  if (yesterdayShift && isOvernightShift(yesterdayShift)) {
    const nowFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone: DEFAULT_ORG_TIMEZONE,
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    });
    const nowTimeHHMM = nowFormatter.format(new Date());
    if (nowTimeHHMM < yesterdayShift.endTime && (!existing || existing.workDate === yesterdayDate)) {
      targetWorkDate = yesterdayDate;
      targetShift = yesterdayShift;
    }
  }

  const workDateAttendance =
    existing && existing.workDate === targetWorkDate
      ? existing
      : await getTodayAttendance(targetWorkDate);

  const nextSessionNum = workDateAttendance ? workDateAttendance.sessions.length + 1 : 1;

  let recordStatus: string = validation.status;
  if (nextSessionNum === 1) {
    const isLate = isClockInLate(now, targetShift, DEFAULT_ORG_TIMEZONE, targetWorkDate);
    if (isLate) {
      recordStatus = "late";
    }
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("require_clock_in_selfie")
    .eq("id", organizationId)
    .maybeSingle();
  if (org?.require_clock_in_selfie && !input?.selfieFileId) {
    throw new Error("A selfie is required to clock in.");
  }

  const record = {
    organization_id: organizationId,
    employee_id: employeeId,
    work_date: targetWorkDate,
    session: nextSessionNum,
    clock_in_at: now,
    status: recordStatus,
    latitude: input?.latitude ?? null,
    longitude: input?.longitude ?? null,
    ip_address: input?.ipAddress ?? null,
    selfie_file_id: input?.selfieFileId ?? null,
  };

  const { data, error } = await supabase
    .from("attendance_records")
    .insert(record)
    .select("id, work_date, session, clock_in_at, clock_out_at, status")
    .single();

  if (error || !data) throw new Error(error?.message ?? "Failed to clock in.");

  const updated = await getTodayAttendance(targetWorkDate);
  if (!updated) throw new Error("Failed to retrieve updated attendance.");
  return updated;
}

export async function clockOut(): Promise<TodayAttendance> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();
  const existing = await getTodayAttendance();
  const now = new Date().toISOString();

  const activeSession = existing?.sessions.find((s) => s.clockOutAt === null);
  if (!activeSession) {
    throw new Error("Clock in first before clocking out.");
  }

  const { data, error } = await supabase
    .from("attendance_records")
    .update({ clock_out_at: now })
    .eq("id", activeSession.id)
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .is("clock_out_at", null)
    .select("id, work_date, session, clock_in_at, clock_out_at, status")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Already clocked out. Please refresh your attendance.");

  const updated = await getTodayAttendance(data.work_date);
  if (!updated) throw new Error("Failed to retrieve updated attendance.");
  return updated;
}

export interface DateGroup {
  work_date: string;
  clock_in_at: string | null;
  clock_out_at: string | null;
  status: string | null;
  totalDurationSeconds: number;
  latitude: number | null;
  longitude: number | null;
  ip_address: string | null;
  shift?: EmployeeShift | null;
  isAutoClockOut?: boolean;
}

export async function listRecentAttendance(limit = 7) {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();

  // Fetch recent records (limit 50 to cover plenty of historical sessions per day)
  const { data, error } = await supabase
    .from("attendance_records")
    .select("work_date, clock_in_at, clock_out_at, status, session, latitude, longitude, ip_address, is_auto_clock_out")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .order("work_date", { ascending: false })
    .order("session", { ascending: true })
    .limit(50);

  if (error) throw new Error(error.message);
  if (!data) return [];

  const groups: Record<string, DateGroup> = {};

  data.forEach((row) => {
    const dateStr = row.work_date;
    if (!groups[dateStr]) {
      groups[dateStr] = {
        work_date: dateStr,
        clock_in_at: row.clock_in_at,
        clock_out_at: row.clock_out_at,
        status: row.status,
        totalDurationSeconds: 0,
        latitude: row.latitude ? Number(row.latitude) : null,
        longitude: row.longitude ? Number(row.longitude) : null,
        ip_address: row.ip_address ?? null,
        isAutoClockOut: Boolean(row.is_auto_clock_out),
      };
    }

    if (row.is_auto_clock_out) {
      groups[dateStr].isAutoClockOut = true;
    }

    if (row.status === "late") {
      groups[dateStr].status = "late";
    }

    // Earliest check-in time of the day (along with its location details if present)
    if (row.clock_in_at && (!groups[dateStr].clock_in_at || new Date(row.clock_in_at) < new Date(groups[dateStr].clock_in_at!))) {
      groups[dateStr].clock_in_at = row.clock_in_at;
      if (row.latitude && row.longitude) {
        groups[dateStr].latitude = Number(row.latitude);
        groups[dateStr].longitude = Number(row.longitude);
      }
      if (row.ip_address) {
        groups[dateStr].ip_address = row.ip_address;
      }
    }

    // Fallback: Populate location/IP from any session of the day if still empty
    if (row.latitude && row.longitude && !groups[dateStr].latitude) {
      groups[dateStr].latitude = Number(row.latitude);
      groups[dateStr].longitude = Number(row.longitude);
    }
    if (row.ip_address && !groups[dateStr].ip_address) {
      groups[dateStr].ip_address = row.ip_address;
    }
    // Latest check-out time of the day
    if (row.clock_out_at) {
      if (!groups[dateStr].clock_out_at || new Date(row.clock_out_at) > new Date(groups[dateStr].clock_out_at!)) {
        groups[dateStr].clock_out_at = row.clock_out_at;
      }
    }

    // Accumulate total duration of completed sessions of the day
    if (row.clock_in_at && row.clock_out_at) {
      const diffMs = new Date(row.clock_out_at).getTime() - new Date(row.clock_in_at).getTime();
      if (diffMs > 0) {
        groups[dateStr].totalDurationSeconds += Math.floor(diffMs / 1000);
      }
    }
  });

  const uniqueDates = Object.keys(groups);
  const shiftsByDate = await resolveEmployeeShiftsBatch(
    supabase,
    organizationId,
    employeeId,
    uniqueDates,
  );

  for (const dateStr of uniqueDates) {
    const shift = shiftsByDate.get(dateStr) ?? null;
    const group = groups[dateStr];
    if (group) {
      group.shift = shift;
      if (group.status !== "late" && group.clock_in_at) {
        if (isClockInLate(group.clock_in_at, shift)) {
          group.status = "late";
        }
      }
    }
  }

  return Object.values(groups)
    .sort((a, b) => b.work_date.localeCompare(a.work_date))
    .slice(0, limit);
}
