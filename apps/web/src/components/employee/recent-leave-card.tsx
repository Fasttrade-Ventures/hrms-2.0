"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "@/components/portal/product-icons";
import { Status, TimeDialog } from "./time-leave";
import { workDateLabel } from "@/lib/employee/time-display";

import { formatDate, RequestStatusPill } from "@/components/employee/employee-shared";
import { daysToHours } from "@hrms/domain";
import type { LeaveRequestRow } from "@/lib/employee/leave";

/** Australia shows hours (standardDayHours set). Malaysia shows days. */
function formatLeaveAmount(days: number, standardDayHours?: number): string {
  if (standardDayHours) {
    const hours = daysToHours(days, standardDayHours);
    return `${hours} Hour${hours === 1 ? "" : "s"}`;
  }
  return days === .5 ? "Half day" : `${days} day${days === 1 ? "" : "s"}`;
}

export function RecentLeaveCard({ requests, standardDayHours }: { requests: LeaveRequestRow[]; standardDayHours?: number }) {
  return (
    <section className="tl-card !pb-2">
      <h2 className="mb-1">Recent leave</h2>
      {requests.slice(0, 3).map(request => (
        <Link key={request.id} className="tl-note" href={`/employee/leave/${request.id}`}>
          <span className="wrap-anywhere"><b>{request.leaveTypeName}</b>
            <small>
              {request.startDate !== request.endDate && `${request.startDate.slice(0, 7) === request.endDate.slice(0, 7) ? Number(request.startDate.slice(8)) : workDateLabel(request.startDate)} – `}
              {workDateLabel(request.endDate)} · {formatLeaveAmount(request.days, standardDayHours)}
            </small>
          </span>
          <Status value={request.status} />
        </Link>
      ))}
      {!requests.length && <p className="tl-empty">No leave requests yet.</p>}
    </section>
  );
}

export function LeaveHistory({
  requests,
  initialViewAll = false,
  standardDayHours,
}: {
  requests: LeaveRequestRow[];
  initialViewAll?: boolean;
  standardDayHours?: number;
}) {
  const [isModalOpen, setIsModalOpen] = useState(initialViewAll);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Filtered requests for the "View All" modal
  const modalFilteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (filterStatus !== "all" && req.status !== filterStatus) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const typeMatch = req.leaveTypeName.toLowerCase().includes(query);
        const reasonMatch = req.reason?.toLowerCase().includes(query);
        const dateMatch = req.startDate.includes(query) || req.endDate.includes(query);
        return typeMatch || Boolean(reasonMatch) || dateMatch;
      }
      return true;
    });
  }, [requests, filterStatus, searchQuery]);

  return (
    <>
      <button className="tl-outline" type="button" onClick={() => setIsModalOpen(true)}>
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 4v6h6M3.5 10a9 9 0 1 1 .7 6M12 7v5l3 2" />
        </svg>
        Leave history
      </button>
      {isModalOpen && (
        <TimeDialog title="All leave requests" close={() => setIsModalOpen(false)}>
          <div className="flex max-h-[65dvh] flex-col">
            {/* Filter & Search Toolbar */}
            <div className="pb-3 border-b border-[var(--border-primary)] space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--foreground-muted)]" />
                <input
                  type="text"
                  placeholder="Search by leave type or reason..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-[var(--radius-md)] border border-[var(--border-primary)] bg-[var(--surface-card)] text-[var(--foreground-primary)] placeholder:text-[var(--foreground-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                {["all", "pending", "approved", "cancelled", "revoked", "rejected"].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setFilterStatus(status)}
                    className={`px-3 py-1 rounded-full font-medium transition-colors capitalize ${
                      filterStatus === status
                        ? "bg-[var(--accent-primary)] text-white"
                        : "bg-[var(--surface-card)] border border-[var(--border-primary)] text-[var(--foreground-secondary)] hover:bg-[var(--surface-muted)]"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {/* Modal Body / Scrollable List */}
            <div className="overflow-y-auto py-4 divide-y divide-[var(--border-primary)] flex-1 min-h-24">
              {modalFilteredRequests.map((req) => (
                <div key={req.id} className="flex items-center justify-between py-3.5 first:pt-0 last:pb-0 gap-4">
                  <div className="flex flex-col gap-1 min-w-0">
                    <Link
                      href={`/employee/leave/${req.id}`}
                      className="text-sm font-semibold text-[var(--foreground-primary)] hover:text-[var(--accent-primary)] truncate"
                      onClick={() => setIsModalOpen(false)}
                    >
                      {req.leaveTypeName}
                    </Link>
                    <span className="text-xs text-[var(--foreground-muted)] font-medium">
                      {formatDate(req.startDate)}
                      {req.endDate !== req.startDate ? ` – ${formatDate(req.endDate)}` : ""}
                      {` · ${formatLeaveAmount(req.days, standardDayHours)}`}
                      {req.halfDay ? " (Half Day)" : ""}
                    </span>
                    {req.reason && (
                      <p className="text-xs text-[var(--foreground-secondary)] italic truncate max-w-md">
                        &ldquo;{req.reason}&rdquo;
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <RequestStatusPill status={req.status} />
                    <Link
                      href={`/employee/leave/${req.id}`}
                      onClick={() => setIsModalOpen(false)}
                      className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                    >
                      View &rarr;
                    </Link>
                  </div>
                </div>
              ))}

              {!modalFilteredRequests.length && (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <p className="text-sm font-medium text-[var(--foreground-secondary)]">No leave requests found</p>
                  <p className="text-xs text-[var(--foreground-muted)] mt-1">
                    Try adjusting your status filter or search query.
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-[var(--border-primary)] p-4 bg-[var(--surface-muted)]/20">
              <span className="text-xs text-[var(--foreground-muted)]">
                Showing {modalFilteredRequests.length} of {requests.length} requests
              </span>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-primary)] bg-[var(--surface-card)] px-4 text-xs font-medium text-[var(--foreground-primary)] hover:bg-[var(--surface-muted)] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </TimeDialog>
      )}
    </>
  );
}
