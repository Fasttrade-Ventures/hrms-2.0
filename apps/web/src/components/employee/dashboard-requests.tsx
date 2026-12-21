"use client";

import Link from "next/link";
import { useState } from "react";
import { PortalIcon } from "@/components/portal/portal-icons";
import { ChevronRight } from "@/components/portal/product-icons";

const requestTypes = {
  leave: { icon: "leave", tone: "bg-[#e7f3e9] text-[#33734b]" },
  claim: { icon: "claims", tone: "bg-[#eaf1fb] text-[#3869a1]" },
  overtime: { icon: "overtime", tone: "bg-[#fcf1db] text-[#92631e]" },
  late: { icon: "report-late", tone: "bg-[#f1ecfa] text-[#705598]" },
  attendance: { icon: "attendance", tone: "bg-[#f1ecfa] text-[#705598]" },
} as const;

export type ActivityItem = {
  id: string;
  type: keyof typeof requestTypes;
  title: string;
  meta: string;
  status: string;
  createdAt: string;
  link: string;
};

function statusTone(status: string) {
  switch (status) {
    case "pending": return "bg-[#fff4de] text-[#925a11]";
    case "approved": return "bg-[#eaf6ed] text-[#277045]";
    case "rejected": return "bg-[var(--danger-soft)] text-[var(--danger)]";
    default: return "bg-[var(--surface-muted)] text-[var(--foreground-secondary)]";
  }
}

export function DashboardRequests({ recent, pending }: { recent: ActivityItem[]; pending: ActivityItem[] }) {
  const [pendingOnly, setPendingOnly] = useState(false);
  const filtered = pendingOnly && pending.length > 0;
  const rows = filtered ? pending : recent;
  return (
    <section className="rounded-2xl border border-[var(--border-primary)] bg-white px-4 pt-4 pb-2 sm:px-6 sm:pt-6">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold tracking-tight sm:text-lg">My requests</h2>
        {pending.length > 0 && (
          <button
            aria-pressed={filtered}
            className="flex min-h-9 items-center gap-2 rounded-lg border border-[var(--border-primary)] px-2.5 text-xs font-medium hover:bg-[var(--surface-muted)] aria-pressed:bg-[var(--surface-accent-soft)] sm:text-[13px]"
            onClick={() => setPendingOnly(!filtered)}
            type="button"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M2 4h12M4 8h8M6 12h4" />
            </svg>
            {filtered ? "Show recent" : `Pending (${pending.length})`}
          </button>
        )}
      </div>
      <div className="divide-y divide-[var(--border-primary)]" aria-live="polite">
        {rows.map((item) => {
          const { icon, tone } = requestTypes[item.type];
          return (
            <Link key={`${item.type}-${item.id}`} href={item.link} className="group flex min-h-[72px] items-center gap-2 py-3 text-sm sm:gap-3">
              <span className={`hidden size-9 shrink-0 place-items-center rounded-xl min-[365px]:grid ${tone}`}>
                <PortalIcon name={icon} />
              </span>
              <span className="min-w-0 grow wrap-anywhere">
                <span className="block font-medium group-hover:underline">{item.title}</span>
                <span className="mt-0.5 block text-xs text-[var(--foreground-muted)] sm:text-[13px]">{item.meta}</span>
              </span>
              <span className={`flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-medium capitalize sm:text-xs ${statusTone(item.status)}`}>
                <span className="size-1.5 rounded-full bg-current" />
                {item.status.replaceAll("_", " ")}
              </span>
              <ChevronRight className="hidden size-4 shrink-0 text-[var(--foreground-muted)] sm:block" />
            </Link>
          );
        })}
        {!rows.length && <p className="py-6 text-sm text-[var(--foreground-muted)]">No requests yet.</p>}
      </div>
    </section>
  );
}
