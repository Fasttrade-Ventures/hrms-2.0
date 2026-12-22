"use client";

import { useActionState, useState } from "react";

import {
  submitCorrectionAction,
  withdrawCorrectionAction,
  type CorrectionActionState,
} from "@/app/(employee)/employee/profile/corrections/actions";
import { formatBenefitDate } from "@/lib/benefits/plan-rules";
import {
  CORRECTION_LABELS,
  CORRECTION_TYPES,
  type CorrectionType,
} from "@/lib/employees/profile-change-rules";
import type { CorrectionRecord } from "@/lib/employees/profile-changes";
import "@/components/portal/field-grid.css";
import "@/components/learning/learning.css";
import "@/components/forms/forms.css";

import { DetailCard } from "./detail";

const initialState: CorrectionActionState = {};

const HINTS: Record<CorrectionType, { placeholder: string; note: string }> = {
  full_name: {
    placeholder: "The full name as it should read",
    note: "Use the name on your IC or passport.",
  },
  ic_number: {
    placeholder: "880411-10-5234",
    note: "12 digits, with or without dashes.",
  },
  other: {
    placeholder: "Optional, what the record should say",
    note: "Tell HR what is wrong and what should change. At least 10 characters.",
  },
};

const STATUS_LABEL: Record<CorrectionRecord["status"], string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Not approved",
  withdrawn: "Withdrawn",
};

const STATUS_CHIP: Record<CorrectionRecord["status"], string | undefined> = {
  pending: "In progress",
  approved: "Complete",
  rejected: "Overdue",
  withdrawn: undefined,
};

export function CorrectionsSection({
  current,
  requests,
}: {
  current: { fullName: string; icNumber: string };
  requests: CorrectionRecord[];
}) {
  const [state, action, pending] = useActionState(submitCorrectionAction, initialState);
  const [type, setType] = useState<CorrectionType>("full_name");

  const currentValue =
    type === "full_name" ? current.fullName : type === "ic_number" ? current.icNumber : "";

  return (
    <div className="tl-rail">
      <DetailCard title="New request">
        <form action={action} className="lr-form">
          <div className="field-grid">
            <label className="field-label field-wide">
              What needs fixing
              <select
                name="type"
                onChange={(event) => setType(event.target.value as CorrectionType)}
                value={type}
              >
                {CORRECTION_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {CORRECTION_LABELS[item]}
                  </option>
                ))}
              </select>
            </label>
            {type !== "other" ? (
              <label className="field-label field-wide">
                Current value
                <input readOnly value={currentValue || "Not recorded"} />
              </label>
            ) : null}
            <label className="field-label field-wide">
              Corrected value {type === "other" ? <small>Optional</small> : null}
              <input maxLength={300} name="requestedValue" placeholder={HINTS[type].placeholder} />
            </label>
            <label className="field-label field-wide">
              Note for HR
              <textarea maxLength={1000} name="note" placeholder="Why it needs changing" rows={3} />
              <small>{HINTS[type].note}</small>
            </label>
          </div>
          {state.error ? <p className="field-error">{state.error}</p> : null}
          {state.ok ? (
            <p className="field-hint">Sent. HR will review it and let you know.</p>
          ) : null}
          <div className="tl-actions">
            <button className="tl-primary" disabled={pending} type="submit">
              {pending ? "Sending…" : "Send request"}
            </button>
          </div>
        </form>
      </DetailCard>

      <DetailCard title="My requests">
        {requests.length === 0 ? (
          <p className="lr-note">You have not sent any correction requests.</p>
        ) : null}
        {requests.map((request) => (
          <div className="lr-row" key={request.id}>
            <div className="lr-main">
              <b>
                {request.typeLabel}
                {request.type !== "other"
                  ? `: ${request.currentValue || "Not recorded"} → ${request.requestedValue}`
                  : ""}
              </b>
              <small>
                Sent {formatBenefitDate(request.createdAt.slice(0, 10))}
                {request.type === "other" && request.requestedValue
                  ? ` · Should say ${request.requestedValue}`
                  : ""}
                {request.note ? ` · ${request.note}` : ""}
                {request.reviewNote ? ` · HR: ${request.reviewNote}` : ""}
              </small>
            </div>
            <span className="lr-chip" data-status={STATUS_CHIP[request.status]}>
              {STATUS_LABEL[request.status]}
            </span>
            {request.status === "pending" ? (
              <form action={withdrawCorrectionAction}>
                <input name="id" type="hidden" value={request.id} />
                <button className="tl-outline" type="submit">
                  Withdraw
                </button>
              </form>
            ) : null}
          </div>
        ))}
      </DetailCard>
    </div>
  );
}
