import Link from "next/link";

import { EmptyState, ListCard, StatusPill } from "@hrms/ui";

import { ManagerCheckIns } from "@/components/check-ins/manager";
import { PortalIcon } from "@/components/portal/portal-icons";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { requireRole } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import { listTeamPerformance } from "@/lib/manager/performance";
import { loadCheckIns } from "@/lib/performance/check-ins";
import { appraisalStatusLabel, appraisalStatusTone } from "@/lib/performance/types";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireRole("manager");
  await requireModule("performance");
  const { tab } = await searchParams;
  if (tab === "check-ins") {
    const data = await loadCheckIns("manager");
    return <ManagerCheckIns data={data} />;
  }

  const rows = await listTeamPerformance().catch(() => []);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Performance appraisals and check-ins for your direct reports."
        title="Team Performance"
      />

      <nav aria-label="Performance" className="flex gap-4 border-b border-[var(--border-primary)] text-sm font-semibold sm:gap-6">
        <Link
          aria-current="page"
          className="border-b-2 border-[var(--accent-primary)] py-3 text-[var(--accent-primary)]"
          href="/manager/team-performance"
        >
          Appraisals
        </Link>
        <Link
          className="py-3 text-[var(--foreground-secondary)] hover:text-[var(--accent-primary)]"
          href="/manager/team-performance?tab=check-ins"
        >
          Check-ins
        </Link>
      </nav>

      <ListCard
        columns={[
          { key: "employee", label: "Employee", className: "min-w-0 flex-1" },
          { key: "cycle", label: "Cycle", className: "hidden sm:block min-w-0 flex-1" },
          { key: "status", label: "Status", className: "w-32 sm:w-36 text-right sm:text-left" },
          { key: "action", label: "", className: "w-20 text-right" },
        ]}
        empty={
          <EmptyState
            description="Appraisal cycles will appear here when HR creates review cycles."
            icon={<PortalIcon name="team-performance" className="h-6 w-6" />}
            title="No appraisals"
          />
        }
        header={<p className="text-sm font-medium">Appraisals ({rows.length})</p>}
        rows={rows.map((row) => ({
          id: row.id,
          cells: {
            employee: (
              <div className="space-y-1">
                <div className="font-semibold text-[var(--foreground-primary)]">
                  {row.employeeName}
                </div>
                <div className="block sm:hidden text-xs text-[var(--foreground-muted)] leading-normal">
                  {[
                    row.cycleName,
                    row.selfRating != null ? `Self ${row.selfRating}/5` : null,
                    row.managerRating != null ? `Manager ${row.managerRating}/5` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
            ),
            cycle: [
              row.cycleName,
              row.selfRating != null ? `Self ${row.selfRating}/5` : null,
              row.managerRating != null ? `Manager ${row.managerRating}/5` : null,
            ]
              .filter(Boolean)
              .join(" · "),
            status: (
              <StatusPill
                label={appraisalStatusLabel(row.status)}
                tone={appraisalStatusTone(row.status)}
              />
            ),
            action: (
              <Link
                className="text-sm font-medium text-[var(--accent-primary)] hover:underline"
                href={`/manager/team-performance/${row.id}`}
              >
                {row.canReview ? "Review" : "View"}
              </Link>
            ),
          },
        }))}
      />
    </div>
  );
}
