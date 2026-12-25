import { TimesheetView } from "@/components/employee/timesheet-view";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import { getOrganizationTimezone } from "@/lib/hr/organization";
import { listRecentAttendance } from "@/lib/employee/attendance";

export default async function Page() {
  const [timeZone, rows] = await Promise.all([getOrganizationTimezone(), listRecentAttendance(30)]);
  return (
    <TimesheetView
      today={orgLocalDateString(new Date(), timeZone)}
      timeZone={timeZone}
      rows={rows.map((r) => ({
        date: r.work_date,
        start: r.clock_in_at,
        end: r.clock_out_at,
        auto: r.isAutoClockOut,
        seconds: r.totalDurationSeconds,
        status: !r.clock_in_at ? "not clocked" : r.status === "late" ? "late" : "on time",
        coordinates: null,
        office: false,
      }))}
    />
  );
}
