"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { saveMyCheckInAction } from "@/app/(employee)/employee/performance/actions";
import type { CheckInNote } from "@/lib/performance/check-ins";
import { appraisalStatusLabel, type EmployeeAppraisalListItem } from "@/lib/performance/types";
import { ArrowRight, ChevronRight, FileCheck2, workplaceDate } from "./workplace";
import { TimeDialog } from "./time-leave";

function SaveNote() {
  const { pending } = useFormStatus();
  return (
    <button className="tl-primary" disabled={pending}>
      {pending ? "Saving…" : "Save check-in"}
    </button>
  );
}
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
export function EmployeePerformance({
  rows,
  notes,
  due,
  interval,
  saved,
  error,
  loadError,
}: {
  rows: EmployeeAppraisalListItem[];
  notes: CheckInNote[];
  due: boolean;
  interval: number;
  saved: boolean;
  error?: string;
  loadError: string | null;
}) {
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<CheckInNote | null>(null);
  const focus = rows.find(actionable) ?? rows[0];
  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div>
          <h1>Performance</h1>
          <p>Manage your appraisals and check in with your manager.</p>
        </div>
      </div>
      {saved && (
        <p role="status" className="tl-wide tl-calc">
          Check-in saved.
        </p>
      )}
      {error && (
        <p className="tl-wide tl-error" role="alert">
          {error}
        </p>
      )}
      <section className="tl-card wp-progress wp-focus">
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
      <section className="tl-card wp-summary">
        <div className="tl-head">
          <h2>Manager check-in</h2>
          <span className="wp-icon">
            <FileCheck2 />
          </span>
        </div>
        {due && <b>Check-in due</b>}
        <small>
          {notes[0] && (
            <>
              Last check-in · {workplaceDate(notes[0].metOn)}
              <br />
            </>
          )}
          Share a short update every {interval} days.
        </small>
        <button className="tl-outline" onClick={() => setAdding(true)}>
          ＋ Add check-in
        </button>
      </section>
      <section className="tl-card self-start">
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
      <section className="tl-card self-start">
        <h2>Check-in notes</h2>
        {loadError ? (
          <p role="alert" className="tl-error">
            {loadError}
          </p>
        ) : !notes.length ? (
          <p className="tl-empty">No check-ins yet.</p>
        ) : (
          notes.map((n) => (
            <button key={n.id} className="wp-task" onClick={() => setNote(n)}>
              <span className="min-w-0">
                <b>
                  {workplaceDate(n.metOn)} · {n.authorName}
                </b>
                <small className="truncate">{n.body}</small>
              </span>
              <ChevronRight />
            </button>
          ))
        )}
      </section>
      {note && (
        <TimeDialog title={workplaceDate(note.metOn)} close={() => setNote(null)}>
          <b>{note.authorName}</b>
          <p className="whitespace-pre-wrap">{note.body}</p>
        </TimeDialog>
      )}
      {adding && (
        <TimeDialog title="New check-in" close={() => setAdding(false)}>
          <form action={saveMyCheckInAction} className="grid gap-4">
            <label className="tl-field">
              Check-in note
              <textarea
                id="check-in-body"
                name="body"
                required
                rows={4}
                maxLength={2000}
                placeholder="What moved forward, and what needs attention?"
              />
            </label>
            <small>Shared with your manager, separate from your appraisal.</small>
            <SaveNote />
          </form>
        </TimeDialog>
      )}
    </div>
  );
}
