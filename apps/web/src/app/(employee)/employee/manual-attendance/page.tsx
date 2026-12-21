import { submitManualAttendance } from "@/app/(employee)/employee/actions";
import { TimeRequestView } from "@/components/employee/time-request-view";
import { listAttendanceCorrections } from "@/lib/employee/requests";
import { orgLocalDateString, orgTimezoneForCountry } from "@/lib/datetime/org-timezone";
import { getOrganizationCountry } from "@/lib/hr/organization";
import { requestDay } from "../request-day";
import { isWorkDate, shiftTime } from "@/lib/employee/time-display";

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const [country, rows] = await Promise.all([
    getOrganizationCountry(),
    listAttendanceCorrections(),
  ]);
  const { date } = await searchParams;
  const initialDate = isWorkDate(date)
    ? date
    : orgLocalDateString(new Date(), orgTimezoneForCountry(country, null));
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
