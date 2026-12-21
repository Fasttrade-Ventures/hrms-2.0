import { TimesheetView } from "@/components/employee/timesheet-view";
import { orgLocalDateString, orgTimezoneForCountry } from "@/lib/datetime/org-timezone";
import { getOrganizationCountry } from "@/lib/hr/organization";
import { listRecentAttendance } from "@/lib/employee/attendance";

export default async function Page() {
  const [country, rows] = await Promise.all([getOrganizationCountry(), listRecentAttendance(30)]);
  const timeZone = orgTimezoneForCountry(country, null);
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
