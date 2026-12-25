import Link from "next/link";

import { PortalSectionCard } from "@/components/portal/portal-section";
import type { StatutoryDataGap } from "@/lib/payroll/statutory-precheck";

export function StatutoryPrecheckCard({
  gaps,
  holidayIssues = [],
}: {
  gaps: StatutoryDataGap[];
  holidayIssues?: string[];
}) {
  if (gaps.length === 0 && holidayIssues.length === 0) return null;
  return (
    <div className="space-y-4" data-testid="statutory-precheck">
      {holidayIssues.length > 0 ? (
        <PortalSectionCard
          description="Public holidays drive rest-day and holiday overtime rates. Update the holiday calendar under Organisation."
          title="Holiday calendar below the Employment Act minimum"
        >
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {holidayIssues.map((issue) => (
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
