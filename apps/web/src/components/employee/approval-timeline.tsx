import { Check, Clock, X } from "@/components/portal/product-icons";
import type { TimelineStep } from "@/lib/employee/requests";
import { DetailCard } from "./detail";
import { workplaceDate } from "./workplace";
import { clockLabel } from "@/lib/employee/time-display";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";

export function requestTimestamp(value: string, timeZone: string) {
  const date = orgLocalDateString(new Date(value), timeZone);
  return `${workplaceDate(date)} · ${clockLabel(value, timeZone)}`;
}

export function ApprovalTimeline({ steps, timeZone }: { steps: TimelineStep[]; timeZone: string }) {
  if (!steps.length) return null;
  return (
    <DetailCard title="Approval history">
      <ol className="ed-trail">
        {steps.map((step, i) => {
          const done = ["completed", "approved"].includes(step.status);
          const pending = step.status === "pending";
          const stopped = ["rejected", "cancelled", "revoked"].includes(step.status);
          return (
            <li key={i}>
              <span
                className={`ed-mark ${done ? "done" : pending ? "waiting" : stopped ? "bad" : ""}`}
              >
                {done ? <Check /> : stopped ? <X /> : pending ? <Clock /> : "·"}
              </span>
              <div>
                <b>{step.label}</b>
                {step.isEscalated && <span className="tl-status waiting ml-2">Escalated</span>}
                {step.stepOrder === 0 && step.approverName && <small>{step.approverName}</small>}
                {step.stepOrder != null && step.stepOrder > 0 && (
                  <small>
                    {[
                      pending
                        ? "Awaiting decision"
                        : step.status === "waiting"
                          ? "Upcoming"
                          : step.status.charAt(0).toUpperCase() + step.status.slice(1),
                      step.approverName,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                )}
                {step.actedAt && <small>{requestTimestamp(step.actedAt, timeZone)}</small>}
                {step.comment && <p className="tl-calc mt-2 whitespace-pre-wrap">{step.comment}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </DetailCard>
  );
}
