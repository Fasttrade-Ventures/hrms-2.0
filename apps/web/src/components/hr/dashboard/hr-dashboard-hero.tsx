import Link from "next/link";

export function HrDashboardHero({
  greeting,
  firstName,
  description,
}: {
  greeting: string;
  firstName: string;
  description: string;
}) {
  return (
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end sm:gap-6">
      <div className="min-w-0 max-w-[640px] space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground-primary)] sm:text-[26px]">
          {greeting}, {firstName}
        </h1>
        <p className="text-xs leading-relaxed text-[var(--foreground-muted)] sm:text-sm">
          {description}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Link
          className="inline-flex h-9 items-center justify-center rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--accent-hover)] sm:text-[13px]"
          href="/hr/employees/create"
        >
          + Add employee
        </Link>
        <Link
          className="inline-flex h-9 items-center justify-center rounded-xl border border-[var(--border-primary)] bg-[var(--surface-card)] px-3.5 text-xs font-semibold text-[var(--foreground-primary)] transition-colors hover:bg-[var(--surface-muted)] sm:text-[13px]"
          href="/hr/payroll"
        >
          Open payroll
        </Link>
        <Link
          className="inline-flex h-9 items-center justify-center rounded-xl border border-[var(--border-primary)] bg-[var(--surface-card)] px-3.5 text-xs font-semibold text-[var(--foreground-primary)] transition-colors hover:bg-[var(--surface-muted)] sm:text-[13px]"
          href="/hr/apply-behalf"
        >
          Apply on behalf
        </Link>
      </div>
    </div>
  );
}
