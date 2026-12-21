"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "@/components/portal/product-icons";
import { TimeDialog } from "./time-leave";
import { ExternalLink, WorkplaceIcon } from "./workplace";
import { DetailCard } from "./detail";
import {
  cancelClaimAction,
  cancelLeaveAction,
  cancelOvertimeAction,
  revokeClaimAction,
  revokeLeaveAction,
  revokeOvertimeAction,
} from "@/app/(employee)/employee/actions";

const decisions = {
  leave: [cancelLeaveAction, revokeLeaveAction],
  claim: [cancelClaimAction, revokeClaimAction],
  overtime: [cancelOvertimeAction, revokeOvertimeAction],
} as const;

export function RequestDecision({
  requestId,
  kind,
  status,
  summary,
}: {
  requestId: string;
  kind: keyof typeof decisions;
  status: string;
  summary: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  if (status !== "pending" && status !== "approved") return null;
  const cancel = status === "pending";
  const label = `${cancel ? "Cancel" : "Revoke"} ${kind}`;
  const close = () => {
    if (!pending) {
      setOpen(false);
      setError("");
    }
  };
  return (
    <DetailCard title="Manage request">
      <p className="ed-copy">
        {cancel
          ? "You can cancel before a decision is made."
          : `Revoking removes the approved ${kind} request.`}
      </p>
      <div className="tl-actions ed-buttons">
        <button className="tl-outline ed-danger" onClick={() => setOpen(true)}>
          <WorkplaceIcon name="back" />
          {cancel ? "Cancel request" : label}
        </button>
      </div>
      {open && (
        <TimeDialog title={`${label}?`} close={close} busy={pending}>
          <div className="tl-calc">{summary}</div>
          <p>
            {cancel
              ? "This request will leave the approval queue."
              : "You’ll need a new request if you want it reviewed again."}
            {kind === "leave" && " The leave days will return to your balance."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pending) return;
              const data = new FormData(e.currentTarget);
              data.set("requestId", requestId);
              setError("");
              start(async () => {
                const result = await decisions[kind][cancel ? 0 : 1]({}, data);
                if (result.error) {
                  setError(result.error);
                  return;
                }
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <label className="tl-field">
              {cancel ? "Reason (optional)" : "Reason for revocation"}
              <textarea
                id="action-reason"
                rows={3}
                required={!cancel}
                name="reason"
                disabled={pending}
                placeholder="Add a note for your manager"
              />
            </label>
            {error && (
              <p role="alert" className="tl-error">
                {error}
              </p>
            )}
            <div className="tl-actions ed-buttons">
              <button className="tl-outline" type="button" disabled={pending} onClick={close}>
                Keep {kind}
              </button>
              <button className="tl-primary ed-danger" disabled={pending}>
                {pending ? "Processing…" : label}
              </button>
            </div>
          </form>
        </TimeDialog>
      )}
    </DetailCard>
  );
}

export function DetailAttachment({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const href = `/api/files/${encodeURIComponent(id)}/download`;
  const image = /\.(png|jpe?g|webp|gif)$/i.test(name);
  return (
    <>
      <button type="button" className="wp-task ed-file" onClick={() => setOpen(true)}>
        <span className="wp-icon">
          <FileText />
        </span>
        <span>
          <b>{name}</b>
          <small>View attachment</small>
        </span>
        <ExternalLink />
      </button>
      {open && (
        <TimeDialog title={name} close={() => setOpen(false)}>
          {image && !failed ? (
            // Signed file redirects must use the authenticated download route, not the image optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="max-h-[50dvh] w-full object-contain"
              alt={name}
              src={href}
              onError={() => setFailed(true)}
            />
          ) : (
            <p className="ed-copy">Open the file in a new tab or download it to your device.</p>
          )}
          <div className="tl-actions ed-buttons">
            <a className="tl-outline" href={href} target="_blank" rel="noopener noreferrer">
              Open file <ExternalLink />
            </a>
            <a className="tl-primary" href={href} download={name}>
              <WorkplaceIcon name="download" />
              Download
            </a>
          </div>
        </TimeDialog>
      )}
    </>
  );
}
