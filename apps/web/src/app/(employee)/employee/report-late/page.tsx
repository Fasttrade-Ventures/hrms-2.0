import { submitLateReport } from "@/app/(employee)/employee/actions";
import { TimeRequestView } from "@/components/employee/time-request-view";
import { listLateReports } from "@/lib/employee/requests";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import { getOrganizationTimezone } from "@/lib/hr/organization";
import { requestDay } from "../request-day";
import { shiftTime } from "@/lib/employee/time-display";

export default async function Page() {
  const [orgTimeZone, rows] = await Promise.all([getOrganizationTimezone(), listLateReports()]);

  const initialDate = orgLocalDateString(new Date(), orgTimeZone);
  return (
    <TimeRequestView
      key={initialDate}
      kind="report-late"
      action={submitLateReport}
      initial={await requestDay("report-late", initialDate)}
      rows={rows.map((r) => ({
        id: r.id,
        date: r.requestDate,
        note: r.reason,
        status: r.status,
        values: [shiftTime(r.actualArrivalTime)],
      }))}
    />
  );
}
