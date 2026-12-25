"use client";

import Link from "next/link";
import { useState } from "react";

import { EmptyState } from "@hrms/ui";

import { PortalIcon } from "@/components/portal/portal-icons";
import { PortalAvatar } from "@/components/portal/portal-primitives";
import type { HrActionQueueRow } from "@/lib/hr/dashboard";

const toneClass = {
  leave: "bg-[var(--surface-accent-soft)] text-[var(--accent-primary)]",
  claim: "bg-[#eaf1fb] text-[#285082]",
  ot: "bg-[#fef3c7] text-[#92400e]",
  late: "bg-[var(--danger-soft)] text-[var(--danger)]",
  neutral: "bg-[var(--surface-muted)] text-[var(--foreground-secondary)]",
};

const FILTERS: Array<{ key: "all" | HrActionQueueRow["typeTone"]; label: string }> = [
  { key: "all", label: "All" },
  { key: "leave", label: "Leave" },
  { key: "claim", label: "Claims" },
  { key: "ot", label: "OT" },
  { key: "late", label: "Late" },
];

const MAX_ROWS = 5;

export function HrActionQueue({ rows, totalPending }: { rows: HrActionQueueRow[]; totalPending?: number }) {
  const [filter, setFilter] = useState<"all" | HrActionQueueRow["typeTone"]>("all");
  const filtered = rows.filter((row) => filter === "all" || row.typeTone === filter);
  const visible = filtered.slice(0, MAX_ROWS);
  const showViewAll = (totalPending ?? rows.length) > MAX_ROWS || rows.length > 0;

  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-primary)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]">
      <div className="flex flex-col gap-3 border-b border-[var(--border-primary)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[var(--foreground-primary)]">HR action queue</h2>
            {typeof totalPending === "number" && totalPending > 0 ? (
              <span className="rounded-full bg-[var(--surface-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)] tabular-nums">
                {totalPending}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">
            Org-wide requests waiting for HR review
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rows.length > 0 ? (
            <div className="flex items-center gap-1">
              {FILTERS.map((item) => {
                const active = filter === item.key;
                return (
                  <button
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[var(--accent-primary)] text-white"
                        : "border border-[var(--border-primary)] bg-[var(--surface-primary)] text-[var(--foreground-muted)] hover:text-[var(--foreground-primary)]"
                    }`}
                    key={item.key}
                    onClick={() => setFilter(item.key)}
                    type="button"
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : null}
          {showViewAll ? (
            <Link
              className="shrink-0 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              href="/hr/operations"
            >
              View all →
            </Link>
          ) : null}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="p-6">
          <EmptyState
            description={
              filter === "all"
                ? "Nothing needs HR attention right now."
                : "No pending items in this category."
            }
            icon={<PortalIcon name="approvals" />}
            title="Queue is clear"
            variant="flat"
          />
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-primary)]">
          {visible.map((row) => (
            <div
              className="grid gap-2.5 px-5 py-3.5 transition-colors hover:bg-[var(--surface-primary)]/70 max-lg:grid-cols-1 lg:grid-cols-[68px_minmax(0,170px)_minmax(0,1fr)_72px_auto] lg:items-center"
              key={row.id}
            >
              <span
                className={`inline-flex w-fit rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${toneClass[row.typeTone]}`}
              >
                {row.type}
              </span>
              <div className="flex min-w-0 items-center gap-2">
                <PortalAvatar name={row.employeeName} />
                <span className="truncate text-[13px] font-semibold text-[var(--foreground-primary)]">
                  {row.employeeName}
                </span>
              </div>
              <p className="min-w-0 truncate text-xs text-[var(--foreground-secondary)]">{row.details}</p>
              <p className="text-xs tabular-nums text-[var(--foreground-muted)] lg:text-right">{row.timeLabel}</p>
              <div className="lg:flex lg:justify-end">
                <Link
                  className="inline-flex h-8 w-full items-center justify-center rounded-lg border border-[var(--border-primary)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--foreground-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] lg:w-auto"
                  href={row.href}
                >
                  Review
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
