"use client";

import Link from "next/link";
import { appraisalStatusLabel, type EmployeeAppraisalListItem } from "@/lib/performance/types";
import { ArrowRight, ChevronRight, FileCheck2, workplaceDate } from "./workplace";

function actionable(r: EmployeeAppraisalListItem) {
  return r.status === "draft" && !r.cycleClosed;
}
function ReviewStatus({ row }: { row: EmployeeAppraisalListItem }) {
  const tone =
    actionable(row) || row.status === "pending"
      ? "waiting"
      : row.status === "approved"
        ? "good"
        : row.status === "rejected"
          ? "bad"
          : "";
  return (
    <span className={`tl-status ${tone}`}>
      {actionable(row)
        ? "To start"
        : row.cycleClosed && row.status === "draft"
          ? "Closed"
          : appraisalStatusLabel(row.status)}
    </span>
  );
}
export function EmployeePerformance({ rows }: { rows: EmployeeAppraisalListItem[] }) {
  const focus = rows.find(actionable) ?? rows[0];
  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div>
          <h1>Performance</h1>
          <p>Manage your appraisals and check in with your manager.</p>
        </div>
      </div>
      <nav aria-label="Performance" className="tl-wide flex gap-4 border-b border-[var(--border-primary)] text-sm font-semibold sm:gap-6">
        <Link
          aria-current="page"
          className="border-b-2 border-[var(--accent-primary)] py-3 text-[var(--accent-primary)]"
          href="/employee/performance"
        >
          Appraisals
        </Link>
        <Link
          className="py-3 text-[var(--foreground-secondary)] hover:text-[var(--accent-primary)]"
          href="/employee/performance?tab=check-ins"
        >
          Check-ins
        </Link>
      </nav>
      <section className="tl-wide tl-card wp-progress wp-focus">
        {focus ? (
          <>
            <div className="tl-row flex-wrap">
              <ReviewStatus row={focus} />
              <small>Due {workplaceDate(focus.dueDate)}</small>
            </div>
            <h2>{focus.cycleName}</h2>
            <p>
              {actionable(focus)
                ? "Reflect on your goals and rate your progress before sharing your review with your manager."
                : "Open your latest appraisal to see the review details."}
            </p>
            <Link className="tl-primary" href={`/employee/performance/${focus.id}`}>
              {actionable(focus) ? "Start self-review" : "View appraisal"}
              <ArrowRight />
            </Link>
          </>
        ) : (
          <>
            <h2>No performance reviews</h2>
            <p>Review cycles will appear here when HR publishes them.</p>
          </>
        )}
      </section>
      <section className="tl-wide tl-card self-start">
        <h2>My appraisals</h2>
        {rows.map((r) => (
          <Link key={r.id} className="wp-task" href={`/employee/performance/${r.id}`}>
            <span className="wp-icon">
              <FileCheck2 />
            </span>
            <span className="min-w-0">
              <b>{r.cycleName}</b>
              <small>Due {workplaceDate(r.dueDate)}</small>
              {(r.selfRating != null || r.managerRating != null) && (
                <small>
                  {[
                    r.selfRating != null && `Self ${r.selfRating}/5`,
                    r.managerRating != null && `Manager ${r.managerRating}/5`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              )}
            </span>
            <span className="ml-auto">
              <ReviewStatus row={r} />
            </span>
            <ChevronRight />
          </Link>
        ))}
        {!rows.length && <p className="tl-empty">No appraisals yet.</p>}
      </section>
    </div>
  );
}
