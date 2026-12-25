import Link from "next/link";

import { PortalSectionCard } from "@/components/portal/portal-section";
import type { StatutoryDataGap } from "@/lib/payroll/statutory-precheck";

export function StatutoryPrecheckCard({ gaps }: { gaps: StatutoryDataGap[] }) {
  if (gaps.length === 0) return null;
  return (
    <div data-testid="statutory-precheck">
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
    </div>
  );
}
