"use server";

import { employeeHolidayNames } from "@/lib/calendar/queries";
import { orgTimezoneForCountry } from "@/lib/datetime/org-timezone";
import { getTodayAttendance } from "@/lib/employee/attendance";
import { getEmployeeAttendanceContext } from "@/lib/employee/attendance-context";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { isWorkDate } from "@/lib/employee/time-display";
import { requireModule } from "@/lib/entitlements";
import { getOrganizationCountry } from "@/lib/hr/organization";

export async function requestDay(
  kind: "manual-attendance" | "report-late" | "replacement-credit",
  date: string,
) {
  if (!isWorkDate(date)) throw new Error("Invalid work date");
  if (kind === "manual-attendance") {
    const [record, country] = await Promise.all([
      getTodayAttendance(date),
      getOrganizationCountry(),
    ]);
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: orgTimezoneForCountry(country, null),
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    return {
      date,
      start: record?.clockInAt ? formatter.format(new Date(record.clockInAt)) : "",
      end: record?.clockOutAt ? formatter.format(new Date(record.clockOutAt)) : "",
    };
  }
  if (kind === "report-late") {
    const { shift } = await getEmployeeAttendanceContext(date);
    return { date, shift };
  }
  await requireModule("replacement");
  const { organizationId, employeeId } = await requireEmployeeContext();
  const holidays = await employeeHolidayNames(organizationId, employeeId, date, date);
  return { date, holiday: holidays[date] };
}
