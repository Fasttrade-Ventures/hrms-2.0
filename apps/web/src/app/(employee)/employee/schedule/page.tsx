import { ScheduleView } from "@/components/employee/schedule-view";
import { employeeHolidayNames } from "@/lib/calendar/queries";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { shiftTime } from "@/lib/employee/time-display";
import { listEmployeeRosterSchedule, addDays } from "@/lib/hr/rosters";

export default async function EmployeeSchedulePage() {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const today = orgLocalDateString();
  const offset = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(today, -offset);
  const [entries, holidays] = await Promise.all([
    listEmployeeRosterSchedule(14, monday),
    employeeHolidayNames(organizationId, employeeId, monday, addDays(monday, 13)),
  ]);
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = addDays(monday, index);
    const entry = entries.find(row => row.workDate === date);
    const holiday = holidays[date];
    return {
      date,
      scheduled: Boolean(entry),
      holiday: Boolean(holiday),
      name: entry?.shiftName ?? (holiday ? "Public holiday" : "Off day"),
      hours: entry && entry.shiftStart !== "—" && entry.shiftEnd !== "—"
        ? `${shiftTime(entry.shiftStart)} – ${shiftTime(entry.shiftEnd)}`
        : null,
      notes: [holiday, entry?.notes].filter(Boolean).join(" · "),
    };
  });

  return <ScheduleView days={days} today={today} />;
}
