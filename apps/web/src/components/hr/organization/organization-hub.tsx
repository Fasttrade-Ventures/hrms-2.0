import { PortalIcon, type PortalIconName } from "@/components/portal/portal-icons";
import { HrStatCards } from "@/components/hr/hr-ui";
import { HrLinkButton } from "@/components/hr/hr-ui.client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { OrgHubData } from "@/lib/hr/organization";

const areaMeta: Record<
  string,
  { icon: PortalIconName; blurb: string; cta: string; createHref?: string }
> = {
  branches: {
    icon: "organization",
    blurb: "Sites, weekend mode, and payroll cutoff day.",
    cta: "Manage branches",
    createHref: "/hr/organization/branches/create",
  },
  departments: {
    icon: "team-performance",
    blurb: "Teams optionally scoped to a branch.",
    cta: "Manage departments",
    createHref: "/hr/organization/departments/create",
  },
  positions: {
    icon: "organization",
    blurb: "Standardized job titles and position catalog.",
    cta: "Manage positions",
    createHref: "/hr/organization/positions/create",
  },
  shifts: {
    icon: "attendance",
    blurb: "Attendance patterns assigned on employee profiles.",
    cta: "Manage shifts",
    createHref: "/hr/organization/shifts/create",
  },
  holidays: {
    icon: "calendar",
    blurb: "Public and company holidays for working-day calc.",
    cta: "Manage holidays",
    createHref: "/hr/organization/holidays/create",
  },
  "leave-types": {
    icon: "leave",
    blurb: "Leave policies, entitlements, and attachment rules.",
    cta: "Manage leave types",
    createHref: "/hr/organization/leave-types/create",
  },
  "claim-types": {
    icon: "claims",
    blurb: "Claim categories, mileage calculation rates, and tax treatment.",
    cta: "Manage claim types",
    createHref: "/hr/organization/claim-types/create",
  },
  "asset-categories": {
    icon: "assets",
    blurb: "Asset types and custom fields for the register.",
    cta: "Manage asset categories",
    createHref: "/hr/organization/asset-categories/create",
  },
  "approval-workflows": {
    icon: "approvals",
    blurb: "Sequential approval chains, step deadlines, and escalation routes.",
    cta: "Manage approval workflows",
    createHref: "/hr/organization/approval-workflows/create",
  },
};

export function OrganizationHub({ data }: { data: OrgHubData }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            Structure &amp; policies
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Organization overview
          </h1>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            Configure the catalogs employees, leave, and attendance rely on.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <HrLinkButton href="/hr/organization/branches/create">+ Add branch</HrLinkButton>
          <HrLinkButton href="/hr/organization/positions/create" variant="outline">
            Add position
          </HrLinkButton>
          <HrLinkButton href="/hr/organization/leave-types" variant="outline">
            Leave types
          </HrLinkButton>
        </div>
      </div>

      <HrStatCards
        columns={3}
        items={[
          { label: "Branches", value: data.branchCount },
          { label: "Departments", value: data.departmentCount },
          { label: "Positions", value: data.positionCount },
          { label: "Shifts", value: data.shiftCount },
          { label: "Holidays", value: data.holidayCount },
          { label: "Leave types", value: data.leaveTypeCount },
        ]}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.modules.map((module) => {
          const meta = areaMeta[module.id];
          return (
            <Card className="flex flex-col rounded-2xl border-[var(--border-primary)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] transition-colors hover:border-[var(--accent-primary)]/40" key={module.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-accent-soft)] text-[var(--accent-primary)]">
                  <PortalIcon name={meta?.icon ?? "organization"} />
                </div>
                <Badge className="tabular-nums" variant="secondary">{module.count}</Badge>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-3">
                <CardTitle>{module.title}</CardTitle>
                <p className="text-sm text-muted-foreground">{module.subtitle}</p>
                <p className="flex-1 text-sm leading-relaxed text-muted-foreground">
                  {meta?.blurb ?? module.details}
                </p>
                <p className="truncate text-xs text-muted-foreground">{module.details}</p>
              </CardContent>
              <CardFooter className="flex flex-wrap gap-2 border-t-0 bg-transparent pt-0">
                <HrLinkButton className="flex-1" href={module.href}>
                  {meta?.cta ?? "Open"}
                </HrLinkButton>
                {meta?.createHref ? (
                  <HrLinkButton href={meta.createHref} variant="outline">
                    Add
                  </HrLinkButton>
                ) : null}
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
