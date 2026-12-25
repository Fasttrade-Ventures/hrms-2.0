import Link from "next/link";

export function HrWorkforcePulse({
  presentPct,
  onLeavePct,
  absentPct,
  presentCount,
  onLeaveCount,
  absentCount,
  totalEmployees,
}: {
  presentPct: number;
  onLeavePct: number;
  absentPct: number;
  presentCount?: number;
  onLeaveCount?: number;
  absentCount?: number;
  totalEmployees?: number;
}) {
  const rows = [
    {
      label: "Present",
      pct: presentPct,
      count: presentCount,
      dot: "bg-[var(--success)]",
      bar: "bg-[var(--success)]",
    },
    {
      label: "On leave",
      pct: onLeavePct,
      count: onLeaveCount,
      dot: "bg-[var(--accent-primary)]",
      bar: "bg-[var(--accent-primary)]",
    },
    {
      label: "Late / absent",
      pct: absentPct,
      count: absentCount,
      dot: "bg-[#d97706]",
      bar: "bg-[#d97706]",
    },
  ];

  const hasSignal = presentPct > 0 || onLeavePct > 0 || absentPct > 0;

  return (
    <section className="shrink-0 rounded-2xl border border-[var(--border-primary)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[var(--foreground-primary)]">Workforce today</h2>
        <Link
          className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
          href="/hr/attendance"
        >
          Attendance →
        </Link>
      </div>

      <div className="mb-3.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[var(--surface-muted)]">
        {hasSignal
          ? rows.map((row) =>
              row.pct > 0 ? (
                <span
                  className={`h-full ${row.bar}`}
                  key={row.label}
                  style={{ width: `${row.pct}%` }}
                />
              ) : null,
            )
          : null}
      </div>

      <div className="space-y-2 text-xs">
        {rows.map((row) => {
          const headcount =
            typeof row.count === "number"
              ? row.label === "Present" && typeof totalEmployees === "number"
                ? `${row.count} / ${totalEmployees} (${row.pct}%)`
                : `${row.count} (${row.pct}%)`
              : `${row.pct}%`;
          return (
            <div className="flex items-center justify-between gap-2" key={row.label}>
              <span className="inline-flex items-center gap-2 font-medium text-[var(--foreground-secondary)]">
                <span className={`size-2 rounded-full ${row.dot}`} />
                {row.label}
              </span>
              <strong className="font-semibold tabular-nums text-[var(--foreground-primary)]">
                {headcount}
              </strong>
            </div>
          );
        })}
      </div>
    </section>
  );
}
