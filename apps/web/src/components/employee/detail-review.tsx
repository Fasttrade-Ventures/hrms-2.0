"use client";
import { useState, useTransition, type ReactNode } from "react";
import { FileText } from "@/components/portal/product-icons";
import { TimeDialog } from "./time-leave";
import { ArrowRight, WorkplaceIcon } from "./workplace";
import { Fact } from "./detail";

export function StatementPreview({ children, title }: { children: ReactNode; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="tl-actions ed-buttons">
      <button type="button" className="tl-outline" onClick={() => setOpen(true)}>
        <FileText />
        Preview statement
      </button>
      {open && (
        <TimeDialog title={title} close={() => setOpen(false)}>
          <div className="ed-statement">{children}</div>
          <div className="tl-actions ed-buttons">
            <button type="button" className="tl-primary" onClick={() => window.print()}>
              <WorkplaceIcon name="print" />
              Print / Save as PDF
            </button>
          </div>
        </TimeDialog>
      )}
    </div>
  );
}

export function AppraisalReview({
  children,
  criteria,
  questions,
  action,
  initial,
}: {
  children: ReactNode;
  criteria: ReactNode;
  questions: { label: string; name: string; comment?: string }[];
  action: (data: FormData) => Promise<void>;
  initial: number | null;
}) {
  const [review, setReview] = useState<{ data: FormData; comments: string } | null>(null);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const comments = new DOMParser().parseFromString(
            String(data.get("selfComments") ?? ""),
            "text/html",
          ).body.textContent;
          setFailed(false);
          setReview({ data, comments });
        }}
      >
        {criteria}
        <fieldset>
          <legend className="font-medium">Overall self-rating</legend>
          <div className="ed-scores">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n}>
                <input
                  type="radio"
                  required
                  name="selfRating"
                  className="sr-only"
                  value={n}
                  defaultChecked={initial === n}
                />
                <span>{n}</span>
              </label>
            ))}
          </div>
          <div className="tl-head mt-2">
            <small>Needs improvement</small>
            <small>Outstanding</small>
          </div>
        </fieldset>
        {children}
        <div className="tl-actions ed-buttons">
          <button className="tl-primary" type="submit">
            Review appraisal <ArrowRight />
          </button>
        </div>
      </form>
      {review && (
        <TimeDialog title="Submit self-appraisal?" busy={pending} close={() => setReview(null)}>
          <Fact label="Overall rating">{String(review.data.get("selfRating"))}/5</Fact>
          {questions.map(({ name, label, comment }) => {
            const answer = String(review.data.get(name) ?? "").trim();
            const note = comment ? String(review.data.get(comment) ?? "").trim() : "";
            return (
              (answer || note) && (
                <div key={name}>
                  <b>{label}</b>
                  <p className="ed-copy whitespace-pre-wrap">
                    {[answer, note].filter(Boolean).join(" · ")}
                  </p>
                </div>
              )
            );
          })}
          {review.comments && <p className="ed-copy whitespace-pre-wrap">{review.comments}</p>}
          <p>
            Your review will be shared with your manager. You won’t be able to edit it after
            submission.
          </p>
          {failed && (
            <p role="alert" className="tl-error">
              Could not submit. Check your answers and try again.
            </p>
          )}
          <div className="tl-actions ed-buttons">
            <button className="tl-outline" disabled={pending} onClick={() => setReview(null)}>
              Edit
            </button>
            <button
              className="tl-primary"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setFailed(false);
                  try {
                    await action(review.data);
                    setReview(null);
                  } catch (error) {
                    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
                    setFailed(true);
                  }
                })
              }
            >
              {pending ? "Submitting…" : "Submit review"}
            </button>
          </div>
        </TimeDialog>
      )}
    </>
  );
}
