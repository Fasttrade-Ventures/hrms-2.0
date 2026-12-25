import Link from "next/link";

import { AnnouncementDashboardWidget } from "@/components/announcements/announcement-dashboard-widget";
import { HrActionQueue } from "@/components/hr/dashboard/hr-action-queue";
import { HrComplianceWatch } from "@/components/hr/dashboard/hr-compliance-watch";
import { HrDashboardHero } from "@/components/hr/dashboard/hr-dashboard-hero";
import { HrWorkforcePulse } from "@/components/hr/dashboard/hr-workforce-pulse";
import { PortalIcon, type PortalIconName } from "@/components/portal/portal-icons";
import {
  getAnnouncementViewer,
  listDashboardAnnouncementItems,
} from "@/lib/announcements/queries";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { hasModule } from "@/lib/entitlements";
import { getHrDashboardData } from "@/lib/hr/dashboard";

function HrKpiCard({
  href,
  label,
  value,
  hint,
  icon,
  iconTone,
  valueTone,
}: {
  href: string;
  label: string;
  value: string;
  hint: string;
  icon: PortalIconName;
  iconTone: string;
  valueTone?: string;
}) {
  return (
    <Link
      className="group flex flex-col justify-between rounded-2xl border border-[var(--border-primary)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--accent-primary)]/40"
      href={href}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--foreground-muted)]">{label}</span>
        <span className={`grid size-8 shrink-0 place-items-center rounded-xl ${iconTone}`}>
          <PortalIcon className="size-4" name={icon} />
        </span>
      </div>
      <div className="mt-2.5">
        <p className={`text-2xl font-bold tracking-tight tabular-nums ${valueTone ?? "text-[var(--foreground-primary)]"}`}>
          {value}
        </p>
        <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">{hint}</p>
      </div>
    </Link>
  );
}

export default async function Page() {
  const [announcementsEnabled, data, employeeContext] = await Promise.all([
    hasModule("announcements"),
    getHrDashboardData(),
    requireEmployeeContext().catch(() => null),
  ]);
  const announcementFeed = announcementsEnabled && employeeContext
    ? await getAnnouncementViewer({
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
    : { pinned: [], latest: [] };

  return (
    <div className="space-y-5">
      <HrDashboardHero
        description={data.heroDescription}
        firstName={data.firstName}
        greeting={data.greeting}
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <HrKpiCard
          hint={`Across ${data.branchCount} ${data.branchCount === 1 ? "branch" : "branches"}`}
          href="/hr/employees"
          icon="employees"
          iconTone="bg-[var(--surface-accent-soft)] text-[var(--accent-primary)]"
          label="Active employees"
          value={String(data.activeEmployees)}
        />
        <HrKpiCard
          hint="Org-wide action queue"
          href="/hr/operations"
          icon="approvals"
          iconTone="bg-[#fef3c7] text-[#b45309]"
          label="Pending requests"
          value={String(data.pendingRequests)}
          valueTone={data.pendingRequests > 0 ? "text-[#92400e]" : undefined}
        />
        <HrKpiCard
          hint="Next 30 days"
          href="/hr/documents/compliance"
          icon="documents"
          iconTone="bg-[#fee4e2] text-[#991b1b]"
          label="Docs expiring"
          value={String(data.docsExpiring)}
          valueTone={data.docsExpiring > 0 ? "text-[#991b1b]" : undefined}
        />
        <HrKpiCard
          hint="This pay cycle"
          href="/hr/payroll"
          icon="payroll"
          iconTone="bg-[#eaf1fb] text-[#285082]"
          label="Est. monthly payout"
          value={data.estimatedPayout}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <HrActionQueue rows={data.actionQueue} totalPending={data.pendingRequests} />
        <div className="flex min-h-0 flex-col gap-4">
          <HrWorkforcePulse
            absentCount={data.workforce.absentCount}
            absentPct={data.workforce.absentPct}
            onLeaveCount={data.workforce.onLeaveCount}
            onLeavePct={data.workforce.onLeavePct}
            presentCount={data.workforce.presentCount}
            presentPct={data.workforce.presentPct}
            totalEmployees={data.workforce.totalEmployees}
          />
          <HrComplianceWatch rows={data.compliance} />
          {announcementsEnabled ? (
            <AnnouncementDashboardWidget
              basePath="/hr/announcements"
              items={announcementFeed.latest}
              pinnedItems={announcementFeed.pinned}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
