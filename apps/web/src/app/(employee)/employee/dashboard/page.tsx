import Link from "next/link";

import { DashboardRequests, type ActivityItem } from "@/components/employee/dashboard-requests";
import { ChevronRight } from "@/components/portal/product-icons";
import { PortalIcon } from "@/components/portal/portal-icons";
import { formatDate } from "@/components/employee/employee-shared";
import { DashboardClockPanel } from "@/components/employee/dashboard-clock-panel";
import { getEmployeeAttendanceContext } from "@/lib/employee/attendance-context";
import {
  getAnnouncementViewer,
  listDashboardAnnouncementItems,
} from "@/lib/announcements/queries";
import {
  getClockInSelfieRequired,
  getTodayAttendance,
} from "@/lib/employee/attendance";
import { getLeaveBalances, listLeaveRequests, requireEmployeeContext } from "@/lib/employee/leave";
import { getMyDocumentComplianceSummary } from "@/lib/employee/documents";
import { getEntitlements } from "@/lib/entitlements";
import { orgLocalDateString, orgTimezoneForCountry } from "@/lib/datetime/org-timezone";
import { formatMoney } from "@/lib/money";
import { getOrganizationDisplay } from "@/lib/organization-display";
import {
  listClaims,
  listOvertimeRequests,
  listLateReports,
  listAttendanceCorrections,
} from "@/lib/employee/requests";
import {
  firstNameFromFullName,
  getCurrentEmployeeDetail,
  greetingForHour,
} from "@/lib/employees/self";
import { loadRecognitionHome } from "@/lib/employee/recognition";

const actions = [
  { label: "Apply leave", href: "/employee/leave", icon: "leave", module: null, color: "bg-[#e7f3e9] text-[#33734b]" },
  { label: "Submit claim", href: "/employee/claims", icon: "claims", module: "claims", color: "bg-[#eaf1fb] text-[#3869a1]" },
  { label: "Request OT", href: "/employee/overtime", icon: "overtime", module: "ot", color: "bg-[#fcf1db] text-[#92631e]" },
  { label: "View payslip", href: "/employee/payslips", icon: "payslips", module: "payroll", color: "bg-[#f1ecfa] text-[#705598]" },
] as const;

const card = "min-w-0 rounded-[20px] border border-[var(--border-primary)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-6";
const heading = "text-[17px] font-semibold tracking-tight sm:text-lg";
const textLink = "flex min-h-8 items-center gap-1 text-[13px] font-semibold text-[var(--accent-primary)] hover:underline";
const leaveOrder = ["annual", "medical", "emergency", "replacement"];
function leaveRank(name: string) {
  const rank = leaveOrder.findIndex((label) => name.toLowerCase().includes(label));
  return rank < 0 ? leaveOrder.length : rank;
}

export default async function Page() {
  const [employee, employeeContext, entitlements, todayAttendance] = await Promise.all([
    getCurrentEmployeeDetail().catch(() => null),
    requireEmployeeContext().catch(() => null),
    getEntitlements(),
    getTodayAttendance().catch(() => null),
  ]);
  const firstName = firstNameFromFullName(employee?.fullName, employee?.email);
  const announcementsEnabled = entitlements.hasModule("announcements");
  const shortcuts = actions.filter((action) => !action.module || entitlements.hasModule(action.module));

  const { currency, country } = await getOrganizationDisplay().catch(() => ({
    currency: "MYR" as const,
    country: "MY" as const,
  }));

  const requireSelfie = employeeContext
    ? await getClockInSelfieRequired(employeeContext.organizationId).catch(() => false)
    : false;

  const [
    balances,
    leaveRequests,
    claims,
    otRequests,
    lateReports,
    attendanceRequests,
    announcementFeed,
    complianceSummary,
    attendanceContext,
    recognitionHome,
  ] = await Promise.all([
    getLeaveBalances().catch(() => null),
    listLeaveRequests().catch(() => []),
    entitlements.hasModule("claims") ? listClaims().catch(() => []) : [],
    entitlements.hasModule("ot") ? listOvertimeRequests().catch(() => []) : [],
    listLateReports().catch(() => []),
    listAttendanceCorrections().catch(() => []),
    employeeContext && announcementsEnabled
      ? getAnnouncementViewer({
          organizationId: employeeContext.organizationId,
          employeeId: employeeContext.employeeId,
          roles: employeeContext.session.membership.roles,
        })
          .then((viewer) =>
            listDashboardAnnouncementItems({
              organizationId: employeeContext.organizationId,
              viewer,
              userId: employeeContext.session.user.id,
            }),
          )
          .catch(() => ({ pinned: [], latest: [] }))
      : Promise.resolve({ pinned: [], latest: [] }),
    entitlements.hasModule("documents") ? getMyDocumentComplianceSummary().catch(() => null) : null,
    getEmployeeAttendanceContext(todayAttendance?.workDate).catch(() => ({ geofence: null, locationModuleEnabled: false, shift: null })),
    employeeContext
      ? loadRecognitionHome(employeeContext.organizationId)
      : Promise.resolve({ notes: [], notesUnavailable: false }),
  ]);

  const announcements = [...announcementFeed.pinned, ...announcementFeed.latest].slice(0, 3);
  const shownBalances = balances?.slice().sort((a, b) => leaveRank(a.leaveTypeName) - leaveRank(b.leaveTypeName)).slice(0, 4);
  const timeZone = orgTimezoneForCountry(country, null);
  const now = new Date();
  const hour = Number(now.toLocaleString("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }));
  const currentMonth = orgLocalDateString(now, timeZone).slice(0, 7);
  const totalOtHours = otRequests
    .filter((req) => req.status === "approved" && req.workDate?.startsWith(currentMonth))
    .reduce((sum, req) => sum + req.hours, 0);

  const activities: ActivityItem[] = [
    ...leaveRequests.map((r) => ({
      id: r.id,
      type: "leave" as const,
      title: r.leaveTypeName,
      meta: `${formatDate(r.startDate)}${r.endDate !== r.startDate ? ` – ${formatDate(r.endDate)}` : ""} · ${r.days} ${r.days === 1 ? "day" : "days"}`,
      status: r.status,
      createdAt: r.createdAt,
      link: `/employee/leave/${r.id}`,
    })),
    ...claims.map((c) => ({
      id: c.id,
      type: "claim" as const,
      title: c.claimTypeName,
      meta: `${formatDate(c.createdAt)} · ${formatMoney(Number(c.amount), currency)}`,
      status: c.status,
      createdAt: c.createdAt,
      link: `/employee/claims/${c.id}`,
    })),
    ...otRequests.map((o) => ({
      id: o.id,
      type: "overtime" as const,
      title: "Overtime",
      meta: `${formatDate(o.workDate)} · ${o.hours}h`,
      status: o.status,
      createdAt: o.createdAt,
      link: `/employee/overtime/${o.id}`,
    })),
    ...lateReports.map((l) => ({
      id: l.id,
      type: "late" as const,
      title: "Late report",
      meta: `${formatDate(l.requestDate)}${l.actualArrivalTime ? ` · Arrived ${l.actualArrivalTime}` : ""}`,
      status: l.status,
      createdAt: l.createdAt,
      link: `/employee/report-late/${l.id}`,
    })),
    ...attendanceRequests.map((a) => ({
      id: a.id,
      type: "attendance" as const,
      title: "Attendance correction",
      meta: `${formatDate(a.requestDate)}`,
      status: a.status,
      createdAt: a.createdAt,
      link: `/employee/attendance`,
    })),
  ];

  activities.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const pending = activities.filter((item) => item.status === "pending");
  const showRail = announcementsEnabled || entitlements.hasModule("ot");

  return (
    <div className="mx-auto grid max-w-[1340px] grid-cols-1 gap-3.5 text-[var(--foreground-primary)] md:grid-cols-[minmax(0,1.65fr)_minmax(310px,1fr)] md:gap-5">
      {complianceSummary && complianceSummary.missing > 0 ? (
        <div className="col-span-full flex flex-col gap-2 rounded-2xl border border-[#f5d08a] bg-[#fffbeb] px-4 py-3 text-xs text-[#92400e] sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 truncate sm:whitespace-normal">
            <strong className="font-semibold text-[#7a2e0e]">
              {complianceSummary.missing} required {complianceSummary.missing === 1 ? "document" : "documents"} missing
            </strong>
            <span>
              {" "}· {complianceSummary.uploadableTypes
                .filter((type) => type.status !== "expiring")
                .map((type) => type.name)
                .join(", ")}
            </span>
          </p>
          <Link
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#b45309] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#93370d]"
            href="/employee/documents"
          >
            Upload now <ChevronRight className="size-3.5" />
          </Link>
        </div>
      ) : null}

      <div className="col-span-full flex items-center justify-between gap-3 pb-1">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.035em] wrap-anywhere sm:text-[32px]">
            {greetingForHour(hour)}, {firstName}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--foreground-muted)] sm:text-[15px]">
            {now.toLocaleDateString("en-GB", { timeZone, dateStyle: "full" })}
          </p>
        </div>
        <Link className="hidden shrink-0 items-center gap-2 rounded-xl border border-[var(--border-primary)] bg-white px-3.5 py-2 text-sm font-medium hover:bg-[var(--surface-muted)] sm:flex" href="/employee/schedule">
          <PortalIcon name="calendar" /> My schedule <ChevronRight className="size-4" />
        </Link>
      </div>

      <DashboardClockPanel
        country={country}
        geofence={attendanceContext.geofence}
        locationModuleEnabled={attendanceContext.locationModuleEnabled}
        requireSelfie={requireSelfie}
        shift={attendanceContext.shift}
        timeZone={timeZone}
        today={todayAttendance}
      />

      <section className={`${card} flex flex-col justify-between gap-3`}>
        <div className="flex items-center justify-between">
          <h2 className={heading}>Leave remaining</h2>
          <Link className={textLink} href="/employee/leave">Details <ChevronRight className="size-4" /></Link>
        </div>
        {shownBalances?.length ? (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:hidden">
              {shownBalances.map((balance) => {
                const { leaveTypeId, leaveTypeName, remainingDays, entitlementDays } = balance;
                const pct = entitlementDays > 0 ? Math.min(100, Math.max(0, (remainingDays * 100) / entitlementDays)) : 0;
                return (
                  <Link
                    className="rounded-xl bg-[var(--surface-primary)] p-3"
                    href="/employee/leave"
                    key={leaveTypeId}
                  >
                    <p className="truncate text-xs font-medium text-[var(--foreground-muted)]">
                      {leaveTypeName.replace(/ leave$/i, "")}
                    </p>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--foreground-primary)]">
                      {remainingDays}
                      <span className="text-xs font-medium text-[var(--foreground-muted)]">/{entitlementDays}d</span>
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full bg-[var(--accent-primary)]" style={{ width: `${pct}%` }} />
                    </div>
                  </Link>
                );
              })}
            </div>
            <div className="hidden space-y-3 sm:block">
              {shownBalances.map((balance) => {
                const { leaveTypeId, leaveTypeName, remainingDays, entitlementDays } = balance;
                return (
                  <div key={leaveTypeId} className="grid grid-cols-[minmax(108px,1.25fr)_1fr_4rem] items-center gap-3 text-sm">
                    <span className="truncate font-medium" title={leaveTypeName}>{leaveTypeName.replace(/ leave$/i, "")}</span>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#ecf0ea]" title={`${remainingDays} of ${entitlementDays} days`}>
                      <div className="h-full rounded-full bg-[#599366]" style={{ width: `${entitlementDays > 0 ? Math.min(100, Math.max(0, remainingDays * 100 / entitlementDays)) : 0}%` }} />
                    </div>
                    <span className="text-right text-[13px] text-[var(--foreground-muted)]">
                      <strong className="text-[15px] font-semibold text-[var(--foreground-primary)]">{remainingDays}</strong> {remainingDays === 1 ? "day" : "days"}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <p className="my-auto text-sm text-[var(--foreground-muted)]">{balances ? "No leave balances assigned." : "Could not load balances. Refresh to try again."}</p>
        )}
      </section>

      <nav aria-label="Quick actions" className="col-span-full row-start-3 grid auto-cols-fr grid-flow-col py-1 sm:divide-x sm:divide-[var(--border-primary)] sm:rounded-2xl sm:border sm:border-[var(--border-primary)] sm:bg-white sm:py-4">
        {shortcuts.map((action) => (
          <Link key={action.href} href={action.href} className="flex flex-col items-center gap-1.5 text-center text-[12px] font-medium tracking-tight transition-colors hover:bg-[var(--surface-muted)] sm:flex-row sm:gap-3 sm:px-3 sm:text-left sm:text-sm xl:px-6">
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${action.color}`}><PortalIcon className="size-5" name={action.icon} /></span>
            {action.label}
            <ChevronRight className="ml-auto hidden size-4 text-[var(--foreground-muted)] xl:block" />
          </Link>
        ))}
      </nav>

      <div className={showRail ? "min-w-0" : "col-span-full"}>
        <DashboardRequests recent={activities.slice(0, 5)} pending={pending} />
      </div>
      {showRail && (
        <div className="grid min-w-0 content-start gap-4">
          {announcementsEnabled && (
            <section className={`${card} !pb-2`}>
              <div className="mb-2 flex items-center justify-between">
                <h2 className={heading}>Announcements</h2>
                <Link className={textLink} href="/employee/announcements">View all <ChevronRight className="size-4" /></Link>
              </div>
              <div className="divide-y divide-[var(--border-primary)]">
                {announcements.map((item) => (
                  <Link key={item.id} href={`/employee/announcements/${item.id}`} className="flex items-center justify-between gap-3 py-4 text-sm font-medium hover:text-[var(--accent-primary)] hover:underline">
                    <span className="wrap-anywhere">{item.title}
                      <span className="mt-1 block text-[13px] font-normal text-[var(--foreground-muted)]">
                        {item.isPinned && "Pinned · "}{formatDate(item.postedAt ?? item.displayFrom)}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-[var(--foreground-muted)]" />
                  </Link>
                ))}
                {!announcements.length && <p className="py-4 text-sm text-[var(--foreground-muted)]">No announcements yet.</p>}
              </div>
            </section>
          )}
          {entitlements.hasModule("ot") && (
            <Link href="/employee/overtime" className={`${card} flex items-center gap-3 text-sm font-medium hover:border-[var(--accent-primary)]`}>
              <PortalIcon name="overtime" />
              <span>{totalOtHours} {totalOtHours === 1 ? "hour" : "hours"} of overtime
                <span className="block text-[13px] font-normal text-[var(--foreground-muted)]">Approved for {now.toLocaleString("en-GB", { timeZone, month: "long" })}</span>
              </span>
              <ChevronRight className="ml-auto size-4" />
            </Link>
          )}
        </div>
      )}
      {employeeContext ? (
        <section className={`${card} col-span-full`}>
          <h2 className={heading}>Recognition</h2>
          <div className="mt-4">
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--foreground-muted)]">
                Notes for you
              </h3>
              {recognitionHome.notesUnavailable ? (
                <p className="mt-3 text-xs text-[var(--foreground-muted)]">
                  Notes could not be loaded. Refresh and try again.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-[var(--border-primary)]">
                  {recognitionHome.notes.map((note) => (
                    <article key={note.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-sm text-[var(--foreground-primary)]">
                        <span className="font-semibold">{note.author.name}</span>
                        <span className="text-[var(--foreground-muted)]">
                          {" "}
                          · {note.manager ? "Manager" : "Peer"}
                        </span>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--foreground-primary)]">{note.body}</p>
                      <p className="mt-1 text-[10px] text-[var(--foreground-muted)]">{formatDate(note.createdAt)}</p>
                    </article>
                  ))}
                  {!recognitionHome.notes.length ? (
                    <p className="text-xs text-[var(--foreground-muted)]">No notes yet.</p>
                  ) : null}
                </div>
              )}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-4 text-sm font-semibold">
              <Link href="/employee/recognition?compose=1" className="rounded-lg bg-[#215839] px-4 py-2 text-white hover:bg-[#173e28]">Give recognition</Link>
              <Link href="/employee/recognition?tab=received" className="hover:underline">View all recognition</Link>
            </div>
          </div>
        </section>
      ) : null}

    </div>
  );
}
