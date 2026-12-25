import { submitManualAttendance } from "@/app/(employee)/employee/actions";
import { TimeRequestView } from "@/components/employee/time-request-view";
import { listAttendanceCorrections } from "@/lib/employee/requests";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import { getOrganizationTimezone } from "@/lib/hr/organization";
import { requestDay } from "../request-day";
import { isWorkDate, shiftTime } from "@/lib/employee/time-display";

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const [orgTimeZone, rows] = await Promise.all([
    getOrganizationTimezone(),
    listAttendanceCorrections(),
  ]);
  const { date } = await searchParams;
  const initialDate = isWorkDate(date) ? date : orgLocalDateString(new Date(), orgTimeZone);
  return (
    <TimeRequestView
      key={initialDate}
      kind="manual-attendance"
      action={submitManualAttendance}
      initial={await requestDay("manual-attendance", initialDate)}
      rows={rows.map((r) => ({
        id: r.id,
        date: r.requestDate,
        note: r.reason,
        status: r.status,
        values: [shiftTime(r.clockInTime ?? ""), shiftTime(r.clockOutTime ?? "")],
      }))}
    />
  );
}
