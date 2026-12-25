import Link from "next/link";

import { PortalSectionCard } from "@/components/portal/portal-section";
import type { StatutoryDataGap } from "@/lib/payroll/statutory-precheck";

export function StatutoryPrecheckCard({
  gaps,
  notices = [],
}: {
  gaps: StatutoryDataGap[];
  notices?: string[];
}) {
  if (gaps.length === 0 && notices.length === 0) return null;
  return (
    <div className="space-y-4" data-testid="statutory-precheck">
      {notices.length > 0 ? (
        <PortalSectionCard
          description="Organisation settings that fall short of the Employment Act or the HRD Corp levy rules. Fix them under Organisation."
          title="Compliance checks"
        >
          <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="compliance-notices">
            {notices.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </PortalSectionCard>
      ) : null}
      {gaps.length > 0 ? (
      <PortalSectionCard
        description="Payroll flags these employees for review instead of guessing. Fix the profile, then regenerate the draft."
        title={`Statutory data missing for ${gaps.length} employee${gaps.length === 1 ? "" : "s"}`}
      >
        <ul className="space-y-2 text-sm">
          {gaps.map((gap) => (
            <li key={gap.employeeId}>
              <Link
                className="font-medium text-[var(--accent-primary)]"
                href={`/hr/employees/${gap.employeeId}/edit`}
              >
                {gap.fullName}
                {gap.employeeNumber ? ` (${gap.employeeNumber})` : ""}
              </Link>
              <span className="text-muted-foreground"> — {gap.missing.join("; ")}</span>
            </li>
          ))}
        </ul>
      </PortalSectionCard>
      ) : null}
    </div>
  );
}
