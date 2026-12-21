import { LeaveApplyForm } from "@/components/employee/leave-apply-form";
import { LeaveHistory, RecentLeaveCard } from "@/components/employee/recent-leave-card";
import { employeeHolidayNames } from "@/lib/calendar/queries";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import { isWorkDate } from "@/lib/employee/time-display";
import { getEntitlements } from "@/lib/entitlements";
import {
  getLeaveBalances,
  listLeaveRequests,
  listLeaveTypes,
  requireEmployeeContext,
} from "@/lib/employee/leave";
import { loadLeaveHolidayDates } from "@/lib/leave/holidays";
import { loadLeaveUnits } from "@/lib/leave/units";
import { createClient } from "@/lib/supabase/server";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ startDate?: string; endDate?: string; view?: string }>;
}) {
  const query = await searchParams;
  const today = orgLocalDateString();
  const defaultStartDate = isWorkDate(query.startDate) ? query.startDate : today;
  const defaultEndDate = isWorkDate(query.endDate) && query.endDate >= defaultStartDate ? query.endDate : defaultStartDate;
  const { organizationId, employeeId } = await requireEmployeeContext();
  const [leaveTypes, requests, balances, holidays, units, entitlements] = await Promise.all([
    listLeaveTypes(),
    listLeaveRequests(),
    getLeaveBalances(),
    loadLeaveHolidayDates(organizationId),
    createClient().then(client => loadLeaveUnits(client, organizationId)),
    getEntitlements(),
  ]);
  const ordered = [...holidays].sort();
  const holidayNames = ordered.length
    ? await employeeHolidayNames(organizationId, employeeId, ordered[0]!, ordered[ordered.length - 1]!).catch(() => ({}))
    : {};
  const standardDayHours = units.country === "AU" ? units.standardDayHours : undefined;

  return (
    <div className="time-leave">
      <div className="tl-intro">
        <div><h1>Leave</h1><p>Check your balance and request time off.</p></div>
        <LeaveHistory requests={requests} initialViewAll={query.view === "all"} standardDayHours={standardDayHours} />
      </div>
      <LeaveApplyForm key={`${defaultStartDate}-${defaultEndDate}`} leaveTypes={leaveTypes} balances={balances}
        defaultStartDate={defaultStartDate} defaultEndDate={defaultEndDate} existingRequests={requests}
        today={today} holidays={holidays} holidayNames={holidayNames} units={units} calendarEnabled={entitlements.hasModule("calendar")}>
        <RecentLeaveCard requests={requests} standardDayHours={standardDayHours} />
      </LeaveApplyForm>
    </div>
  );
}
