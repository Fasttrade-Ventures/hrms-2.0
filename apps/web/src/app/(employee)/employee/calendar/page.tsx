import { EmployeeCalendar } from "@/components/employee/employee-calendar";
import { listEmployeeCalendarDays } from "@/lib/calendar/queries";
import { parseYearMonth } from "@/lib/calendar/parse-filters";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { requireModule } from "@/lib/entitlements";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireModule("calendar");
  const query = await searchParams;
  const today = orgLocalDateString();
  const selected = parseYearMonth({ year: today.slice(0, 4), month: today.slice(5, 7), ...query });
  const year = Number.isInteger(selected.year) && selected.year >= 1000 && selected.year <= 9998
    ? selected.year : Number(today.slice(0, 4));
  const month = Math.trunc(selected.month);
  const { organizationId, employeeId } = await requireEmployeeContext();
  const { events, branchContext } = await listEmployeeCalendarDays({
    organizationId,
    employeeId,
    year,
    month,
  });
  return <EmployeeCalendar key={`${year}-${month}`} events={events} today={today} year={year} month={month}
    weekendMode={branchContext.weekendMode} list={query.view === "list"} />;
}
