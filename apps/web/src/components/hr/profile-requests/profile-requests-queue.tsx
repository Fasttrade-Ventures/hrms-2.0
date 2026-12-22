"use client";

import { useActionState, useCallback, useEffect, useState } from "react";

import {
  reviewCorrectionAction,
  type ReviewActionState,
} from "@/app/(hr)/hr/profile-requests/actions";
import { DetailCard, DetailPage } from "@/components/employee/detail";
import { TimeDialog } from "@/components/employee/time-leave";
import "@/components/portal/field-grid.css";
import "@/components/learning/learning.css";
import "@/components/forms/forms.css";
import { formatBenefitDate } from "@/lib/benefits/plan-rules";
import type { CorrectionQueueItem } from "@/lib/employees/profile-changes";

const initialState: ReviewActionState = {};

const STATUS_LABEL: Record<CorrectionQueueItem["status"], string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Not approved",
  withdrawn: "Withdrawn",
};

export function ProfileRequestsQueue({
  pending,
  decided,
}: {
  pending: CorrectionQueueItem[];
  decided: CorrectionQueueItem[];
}) {
  const [target, setTarget] = useState<string | null>(null);
  const close = useCallback(() => setTarget(null), []);
  const selected = pending.find((item) => item.id === target) ?? null;

  return (
    <DetailPage
      subtitle="Staff requests to correct their name, IC or other details."
      title="Profile change requests"
    >
      <div className="tl-rail">
        <DetailCard title={`Waiting for review (${pending.length})`}>
          {pending.length === 0 ? (
            <p className="lr-note">No requests waiting. You are all caught up.</p>
          ) : null}
          {pending.map((item) => (
            <div className="lr-row" key={item.id}>
              <div className="lr-main">
                <b>
                  {item.employeeName} ({item.employeeNumber}) · {item.typeLabel}
                </b>
                <small>
                  {item.type === "other"
                    ? item.note
                    : `${item.currentValue || "Not recorded"} → ${item.requestedValue}`}
                  {" · Sent "}
                  {formatBenefitDate(item.createdAt.slice(0, 10))}
                </small>
              </div>
              <button className="tl-outline" onClick={() => setTarget(item.id)} type="button">
                Review
              </button>
            </div>
          ))}
        </DetailCard>
      </div>

      <div className="tl-rail">
        <DetailCard title="Recently decided">
          {decided.length === 0 ? <p className="lr-note">No decisions yet.</p> : null}
          {decided.map((item) => (
            <div className="lr-row" key={item.id}>
              <div className="lr-main">
                <b>
                  {item.employeeName} · {item.typeLabel}
                </b>
                <small>
                  {item.reviewedAt
                    ? `Decided ${formatBenefitDate(item.reviewedAt.slice(0, 10))}`
                    : ""}
                  {item.reviewNote ? ` · ${item.reviewNote}` : ""}
                </small>
              </div>
              <span
                className="lr-chip"
                data-status={
                  item.status === "approved"
                    ? "Complete"
                    : item.status === "rejected"
                      ? "Overdue"
                      : undefined
                }
              >
                {STATUS_LABEL[item.status]}
              </span>
            </div>
          ))}
        </DetailCard>
      </div>

      {selected ? <ReviewDialog close={close} item={selected} key={selected.id} /> : null}
    </DetailPage>
  );
}

function ReviewDialog({ item, close }: { item: CorrectionQueueItem; close: () => void }) {
  const [state, action, busy] = useActionState(reviewCorrectionAction, initialState);

  useEffect(() => {
    if (state.ok) close();
  }, [state, close]);

  return (
    <TimeDialog busy={busy} close={close} title={`Review request · ${item.employeeName}`}>
      <form action={action} className="lr-reader lr-form">
        <input name="id" type="hidden" value={item.id} />
        <div className="fm-answers">
          <div>
            <dt>Field</dt>
            <dd>{item.typeLabel}</dd>
          </div>
          {item.type !== "other" ? (
            <>
              <div>
                <dt>Current</dt>
                <dd>{item.currentValue || "Not recorded"}</dd>
              </div>
              <div>
                <dt>Requested</dt>
                <dd>{item.requestedValue}</dd>
              </div>
            </>
          ) : null}
          <div>
            <dt>Employee note</dt>
            <dd>{item.note || "None"}</dd>
          </div>
        </div>
        <label className="field-label">
          Note to employee <small>Required when you reject</small>
          <textarea
            maxLength={1000}
            name="reviewNote"
            placeholder="Shown to the employee with the decision"
            rows={2}
          />
        </label>
        {state.error ? <p className="field-error">{state.error}</p> : null}
        <div className="tl-actions">
          {item.type === "other" ? (
            <button
              className="tl-primary"
              disabled={busy}
              name="decision"
              type="submit"
              value="approved"
            >
              Mark as done
            </button>
          ) : (
            <button
              className="tl-primary"
              disabled={busy}
              name="decision"
              type="submit"
              value="approved"
            >
              Approve and update record
            </button>
          )}
          <button
            className="tl-outline"
            data-danger
            disabled={busy}
            name="decision"
            type="submit"
            value="rejected"
          >
            Reject
          </button>
        </div>
      </form>
    </TimeDialog>
  );
}
