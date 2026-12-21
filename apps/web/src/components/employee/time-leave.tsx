"use client";

import { useActionState, useEffect, useId, useRef, useState, startTransition, type ReactNode } from "react";
import { ChevronRight, X } from "@/components/portal/product-icons";
import type { EmployeeActionState } from "@/app/(employee)/employee/actions";
import "./time-leave.css";

function statusLabel(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " ");
}

export function Status({ value }: { value: string }) {
  const tone = ["pending", "late", "tardy"].includes(value) ? "waiting"
    : ["approved", "on time", "clocked in"].includes(value) ? "good"
    : value === "rejected" ? "bad" : "neutral";
  return <span className={`tl-status ${tone}`}>{statusLabel(value)}</span>;
}

export function HistoryFilter({ values, value, onChange }: {
  values: string[]; value: string; onChange: (status: string) => void;
}) {
  return (
    <label className="tl-filter">
      <svg aria-hidden viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M2 4h12M4 8h8M6 12h4" />
      </svg>
      <select aria-label="Filter by status" value={value} onChange={e => onChange(e.target.value)}>
        <option value="">All statuses</option>
        {Array.from(new Set(values)).map(status => (
          <option key={status} value={status}>{statusLabel(status)}</option>
        ))}
      </select>
      <ChevronRight className="rotate-90" />
    </label>
  );
}

export function TimeDialog({ title, close, children, busy = false }: {
  title: string; close: () => void; children: ReactNode; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="tl-dialog" aria-labelledby={label} onCancel={e => busy ? e.preventDefault() : close()}>
      <div className="tl-head">
        <h2 id={label}>{title}</h2>
        <button type="button" aria-label="Close" disabled={busy} onClick={close}><X className="size-5" /></button>
      </div>
      {children}
    </dialog>
  );
}

/** Snapshot the validated form, including any supporting file, before opening review. */
export function ReviewedRequest({ action, title, disabled, summary, children, hint, reasonPrefix = "", submitLabel }: {
  action: (prev: EmployeeActionState, data: FormData) => Promise<EmployeeActionState>;
  title: "leave" | "overtime" | "correction" | "late report" | "credit claim";
  submitLabel?: string;
  disabled?: boolean;
  summary: ReactNode;
  children: ReactNode;
  hint?: ReactNode;
  reasonPrefix?: string;
}) {
  const [review, setReview] = useState<FormData | null>(null);
  const [state, dispatch, pending] = useActionState(action, {});
  const attachment = review?.get("file");
  const credit = title === "credit claim";
  const reason = review?.get(credit ? "description" : "reason");
  const request = title === "leave" || title === "overtime";
  return (
    <form className="tl-card tl-form" onSubmit={event => {
      event.preventDefault();
      if (pending || disabled || review) return;
      const data = new FormData(event.currentTarget);
      if (reasonPrefix) data.set("reason", `${reasonPrefix} ${data.get("reason") ?? ""}`.trim());
      setReview(data);
    }}>
      <h2>New {title}{request && " request"}</h2>
      {children}
      <label className="tl-field">
        <span>{credit ? "Description" : "Reason"} <small>(optional)</small></span>
        <textarea id={credit ? "description" : "reason"} name={credit ? "description" : "reason"} placeholder={credit ? "Describe the work you completed" : "Add a note for your approver"} rows={2} maxLength={2000 - (reasonPrefix ? reasonPrefix.length + 1 : 0)} />
      </label>
      {!pending && state.error && <p role="alert" className="text-[var(--danger)]">{state.error}</p>}
      {!pending && state.success && <p role="status" className="text-[var(--success)]">{state.success}</p>}
      <div className="tl-submit">
        {hint && <small>{hint}</small>}
        <button className="tl-primary" type="submit" disabled={pending || disabled}>
          {pending ? "Submitting…" : `Review ${request ? "request" : title}`}
          <svg aria-hidden viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none">
            <path d="M3 12h17m-7-7 7 7-7 7" />
          </svg>
        </button>
      </div>
      {review && (
        <TimeDialog title={`Review ${title}`} close={() => setReview(null)}>
          {summary}
          {typeof reason === "string" && reason && <p className="whitespace-pre-wrap">{reason}</p>}
          {attachment instanceof File && attachment.name && <p>Attachment: {attachment.name}</p>}
          <div className="tl-actions">
            <button type="button" className="tl-outline" onClick={() => setReview(null)}>Edit</button>
            <button className="tl-primary" type="button" disabled={pending || disabled} onClick={() => {
              startTransition(() => dispatch(review));
              setReview(null);
            }}>
              {submitLabel ?? (title === "leave" ? "Submit Leave Request" : "Submit OT request")}
            </button>
          </div>
        </TimeDialog>
      )}
    </form>
  );
}
