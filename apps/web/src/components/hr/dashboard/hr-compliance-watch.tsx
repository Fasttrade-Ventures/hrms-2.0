import Link from "next/link";

import { EmptyState } from "@hrms/ui";

import type { HrComplianceRow } from "@/lib/hr/dashboard";

export function HrComplianceWatch({ rows }: { rows: HrComplianceRow[] }) {
  const visible = rows.slice(0, 3);

  return (
    <section className="flex min-h-0 flex-col rounded-2xl border border-[var(--border-primary)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
      <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
        <h2 className="text-base font-bold text-[var(--foreground-primary)]">Compliance watch</h2>
        <Link
          className="shrink-0 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
          href="/hr/documents/compliance"
        >
          View all →
        </Link>
      </div>
      {visible.length === 0 ? (
        <EmptyState description="No missing or expiring required documents." title="All clear" variant="flat" />
      ) : (
        <div className="space-y-2">
          {visible.map((row) => (
            <div
              className="flex items-center gap-2.5 rounded-xl bg-[var(--surface-primary)] px-3 py-2.5"
              key={row.id}
            >
              <div className="flex w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--border-primary)] bg-[var(--surface-card)] px-1 py-1 text-[11px] font-bold text-[var(--accent-primary)]">
                {row.dateLabel}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--foreground-primary)]">
                  {row.title}
                </p>
                <p className="truncate text-[11px] text-[var(--foreground-muted)]">{row.subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
