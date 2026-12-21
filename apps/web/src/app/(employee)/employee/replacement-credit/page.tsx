import { submitReplacementCredit } from "@/app/(employee)/employee/actions";
import { TimeRequestView } from "@/components/employee/time-request-view";
import { listReplacementCredits, getReplacementCreditStats } from "@/lib/employee/requests";
import { orgLocalDateString, orgTimezoneForCountry } from "@/lib/datetime/org-timezone";
import { getOrganizationCountry } from "@/lib/hr/organization";
import { requestDay } from "../request-day";
import { requireModule } from "@/lib/entitlements";

export default async function Page() {
  await requireModule("replacement");
  const [country, rows, stats] = await Promise.all([
    getOrganizationCountry(),
    listReplacementCredits(),
    getReplacementCreditStats(),
  ]);

  const initialDate = orgLocalDateString(new Date(), orgTimezoneForCountry(country, null));
  return (
    <TimeRequestView
      key={initialDate}
      kind="replacement-credit"
      action={submitReplacementCredit}
      initial={await requestDay("replacement-credit", initialDate)}
      stats={stats}
      rows={rows.map((r) => ({
        id: r.id,
        date: r.workDate,
        note: r.description,
        status: r.status,
        values: [
          r.creditDays + " d",
          r.status !== "approved"
            ? "—"
            : r.isConsumed
              ? "Consumed"
              : r.consumedDays > 0
                ? r.remainingDays + " d left"
                : "Available",
        ],
      }))}
    />
  );
}
