import type { ReactNode } from "react";
import type { TimelineStep } from "@/lib/employee/requests";
import { ApprovalTimeline } from "./approval-timeline";
import { DetailCard, DetailPage } from "./detail";
import { DetailAttachment, RequestDecision } from "./detail-actions";
import { Status } from "./time-leave";
import { requestTimestamp } from "./approval-timeline";
import { orgTimezoneForCountry } from "@/lib/datetime/org-timezone";
import { getOrganizationCountry } from "@/lib/hr/organization";

export async function RequestDetail({
  request,
  back,
  title,
  timeline,
  summary,
  identifier,
  kind,
  note,
  attachment,
  children,
  notice,
  extra,
}: {
  request: { id: string; createdAt: string; status: string };
  back: [string, string];
  title: string;
  timeline: TimelineStep[];
  summary: ReactNode;
  identifier?: string;
  kind?: "leave" | "claim" | "overtime";
  note?: string | null;
  attachment?: { id?: string | null; name?: string | null };
  children: ReactNode;
  notice?: string;
  extra?: ReactNode;
}) {
  const { createdAt, status } = request;
  const timeZone = orgTimezoneForCountry(await getOrganizationCountry(), null);
  const closed = status === "cancelled" || status === "revoked";
  const message = closed
    ? `This request was ${status}.${kind === "leave" ? " Your leave balance has been restored." : ""}`
    : notice;
  return (
    <DetailPage
      back={back}
      title={title}
      subtitle={`Submitted ${requestTimestamp(createdAt, timeZone)}`}
      action={<Status value={status} />}
    >
      {message && (
        <div role="status" className="tl-wide tl-calc">
          {message}
        </div>
      )}
      <div className="tl-rail">
        {summary}
        <DetailCard title="Request details">
          {children}
          <h3 className="ed-rule">{kind === "claim" ? "Description" : "Reason"}</h3>
          <p className="ed-copy whitespace-pre-wrap">
            {note?.trim() || `No ${kind === "claim" ? "description" : "reason"} provided.`}
          </p>
          {attachment?.id && (
            <DetailAttachment
              id={attachment.id}
              name={attachment.name || (kind === "claim" ? "Receipt" : "Supporting document")}
            />
          )}
        </DetailCard>
        {extra}
      </div>
      <div className="tl-rail">
        <ApprovalTimeline steps={timeline} timeZone={timeZone} />
        {kind && (
          <RequestDecision
            kind={kind}
            requestId={request.id}
            status={status}
            summary={[title, identifier].filter(Boolean).join(" · ")}
          />
        )}
        {!timeline.length && (
          <DetailCard title="Approval history">
            <p className="ed-copy">No approval history available.</p>
          </DetailCard>
        )}
      </div>
    </DetailPage>
  );
}
