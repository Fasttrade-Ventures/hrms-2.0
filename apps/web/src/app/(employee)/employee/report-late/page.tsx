import { submitLateReport } from "@/app/(employee)/employee/actions";
import { TimeRequestView } from "@/components/employee/time-request-view";
import { listLateReports } from "@/lib/employee/requests";
import { orgLocalDateString, orgTimezoneForCountry } from "@/lib/datetime/org-timezone";
import { getOrganizationCountry } from "@/lib/hr/organization";
import { requestDay } from "../request-day";
import { shiftTime } from "@/lib/employee/time-display";

export default async function Page() {
  const [country, rows] = await Promise.all([getOrganizationCountry(), listLateReports()]);

  const initialDate = orgLocalDateString(new Date(), orgTimezoneForCountry(country, null));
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
