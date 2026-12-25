import Link from "next/link";
import { Clock, FileText } from "@/components/portal/product-icons";
import { getOrganizationCountry } from "@/lib/hr/organization";
import { AttendanceClockPanel } from "@/components/employee/attendance-clock-panel";
import { AttendanceHistory } from "@/components/employee/attendance-history";
import { isPastGraceCutoff } from "@/lib/attendance/shift";
import { isWithinGeofence } from "@/lib/attendance/geofence";
import { orgLocalDateString, orgTimezoneForCountry } from "@/lib/datetime/org-timezone";
import { shiftTime, workDateLabel } from "@/lib/employee/time-display";
import { getEmployeeAttendanceContext } from "@/lib/employee/attendance-context";
import { getTodayAttendance, getClockInSelfieRequired, listRecentAttendance } from "@/lib/employee/attendance";
import { requireEmployeeContext } from "@/lib/employee/leave";

export default async function Page() {
  const employeeContext = await requireEmployeeContext();
  const [today, country] = await Promise.all([getTodayAttendance(), getOrganizationCountry()]);
  const [recent, attendanceContext, requireSelfie] = await Promise.all([
    listRecentAttendance(),
    getEmployeeAttendanceContext(today?.workDate),
    getClockInSelfieRequired(employeeContext.organizationId),
  ]);

  const timeZone = orgTimezoneForCountry(country, null);
  const todayWorkDate = today?.workDate || orgLocalDateString(new Date(), timeZone);
  const isTardy =
    !today?.clockInAt &&
    Boolean(attendanceContext.shift) &&
    isPastGraceCutoff({
      workDate: todayWorkDate,
      shift: attendanceContext.shift,
    });

  const { shift, geofence } = attendanceContext;
  const history = recent.map(row => ({
    date: row.work_date,
    start: row.clock_in_at,
    end: row.clock_out_at,
    seconds: row.totalDurationSeconds,
    auto: row.isAutoClockOut,
    office: Boolean(geofence?.enabled && row.latitude != null && row.longitude != null &&
      isWithinGeofence({ latitude: row.latitude, longitude: row.longitude }, geofence)),
    status: row.clock_in_at ? (row.status === "late" ? "late" : "on time")
      : row.work_date === todayWorkDate && isTardy ? "tardy" : "not clocked",
    coordinates: row.latitude != null && row.longitude != null
      ? `${row.latitude.toFixed(5)}, ${row.longitude.toFixed(5)}` : null,
  }));
  const current = history.find(row => row.date === todayWorkDate);
  const previous = today?.clockInAt && !today.clockOutAt ? history.filter(row => row !== current) : history;
  return (
    <div className="time-leave">
      <div className="tl-intro">
        <div><h1>Attendance</h1><p>{workDateLabel(todayWorkDate, { dateStyle: "full" })}</p></div>
        <div className="tl-actions">
          <Link className="tl-outline" href="/employee/report-late"><Clock />Report late</Link>
          <Link className="tl-outline" href="/employee/manual-attendance"><FileText />Correct attendance</Link>
        </div>
      </div>
      {isTardy && shift && (
        <div role="alert" className="tl-wide rounded-xl bg-amber-50 p-4 text-amber-900">
          Your shift started at {shiftTime(shift.startTime)}{shift.graceMinutes > 0 ? ` and the ${shift.graceMinutes}-minute grace period has passed` : ""}.
          {" "}Clock in or <Link className="font-semibold underline" href="/employee/report-late">report late</Link>.
        </div>
      )}
      <AttendanceClockPanel {...attendanceContext} country={country} timeZone={timeZone} today={today} requireSelfie={requireSelfie}
        locationVerified={Boolean(current?.office && today?.status !== "out_of_range")} />
      <AttendanceHistory rows={previous} timeZone={timeZone} />
    </div>
  );
}
