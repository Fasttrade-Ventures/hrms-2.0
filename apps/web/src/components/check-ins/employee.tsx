"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DetailCard } from "@/components/employee/detail";
import { TimeDialog } from "@/components/employee/time-leave";
import { ChevronRight } from "@/components/portal/product-icons";
import { checkInAction } from "@/lib/performance/check-in-actions";
import {
  moods,
  workloads,
  type CheckInData,
  type CheckInEntry,
  type CheckInMember,
} from "@/lib/performance/check-in-types";
import { CheckInPage, TaskCard, checkInDate } from "./shared";

const labels = {
  draft: "Draft",
  submitted: "Submitted",
  in_review: "In review",
  completed: "Completed",
  legacy: "Note",
};

function period({ start, due }: Pick<CheckInMember, "start" | "due">) {
  if (!start || start === due) return checkInDate(due);
  const from =
    start.slice(0, 7) === due.slice(0, 7)
      ? Number(start.slice(8, 10))
      : checkInDate(start, start.slice(0, 4) !== due.slice(0, 4));
  return `${from} – ${checkInDate(due)}`;
}

function ConversationArt() {
  return (
    <svg className="ci-art" viewBox="0 0 180 144" fill="none" aria-hidden>
      <circle cx="93" cy="74" r="64" fill="#d3e6cb" />
      <g transform="rotate(8 103 78)">
        <path
          fill="#318153"
          d="M73 59h71q15 0 15 15v29q0 14-14 14h-5l-1 16-22-16H73q-14 0-14-14V74q0-15 14-15"
        />
        <path d="M88 85h43m-43 12h29" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g transform="rotate(-9 70 56)">
        <path
          fill="#fff"
          stroke="#a0bf98"
          d="M31 19h72q15 0 15 15v32q0 14-14 14H62L39 96V80h-8q-15 0-15-14V34q0-15 15-15"
        />
        <path
          d="M51 49l10 10 21-21"
          stroke="#23603c"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path
        stroke="#c98e32"
        strokeLinecap="round"
        strokeWidth="4"
        d="M145 14v18m-9-9h18M23 115v11m-6-5h12"
      />
    </svg>
  );
}

type Responses = Pick<CheckInEntry, "mood" | "workload" | "support" | "questions" | "answers">;

function Answers({ entry }: { entry: Responses }) {
  return (
    <>
      <div className="tl-actions">
        {entry.mood && <span className="ci-tag">{entry.mood}</span>}
        {entry.workload && <span className="ci-tag">{entry.workload} workload</span>}
      </div>
      {entry.support && <p className="ci-message">Manager support requested</p>}
      {entry.questions.map((question, i) => (
        <div key={i}>
          <b>{question}</b>
          <p className="ci-answer">{entry.answers[i] || "—"}</p>
        </div>
      ))}
    </>
  );
}

function ReadEntry({ entry, close }: { entry: CheckInEntry; close: () => void }) {
  const legacy = entry.status === "legacy";
  return (
    <TimeDialog title={legacy ? "Check-in note" : "Your check-in"} close={close}>
      <div className="ci-form">
        <small>
          {legacy ? checkInDate(entry.due) : period(entry)} · {labels[entry.status]}
        </small>
        {legacy ? (
          <div>
            <b>{entry.author}</b>
            <p className="ci-answer">{entry.answers[0]}</p>
          </div>
        ) : (
          <>
            <Answers entry={entry} />
            {entry.status !== "draft" && (
              <div>
                <b>Manager feedback</b>
                <p className="ci-answer">
                  {entry.status === "completed"
                    ? entry.feedback || "No feedback provided."
                    : "Awaiting manager review."}
                </p>
              </div>
            )}
            {entry.tasks.length > 0 && (
              <div>
                <b>Action items</b>
                {entry.tasks.map((task) => (
                  <div key={task.id} className="ci-line">
                    <span>
                      {task.text}
                      <small>
                        {task.owner.name} ·{" "}
                        {task.done ? "Completed" : `Due ${checkInDate(task.due)}`}
                      </small>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </TimeDialog>
  );
}

function Choices({
  title,
  items,
  value,
  change,
}: {
  title: string;
  items: readonly string[];
  value: string;
  change: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="ci-choices">
        {items.map((item, i) => (
          <button
            key={item}
            type="button"
            aria-pressed={item === value}
            onClick={() => change(item)}
          >
            {items === moods && (
              <svg
                width="25"
                height="25"
                viewBox="0 0 24 24"
                aria-hidden
                fill="none"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinecap="round"
              >
                <circle cx="12" cy="12" r="9.5" />
                <path d={`M8.5 9h.2m6.6 0h.2M8 15q4 ${[-6, -3, 0, 4, 6][i]} 8 0`} />
              </svg>
            )}
            {item}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Compose({
  member,
  template,
  manager,
  close,
}: {
  member: CheckInMember;
  template: string[];
  manager: string;
  close: (notice?: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(() => {
    const draft = member.current;
    const questions = draft?.questions ?? template;
    return {
      start: draft?.start ?? member.start,
      due: draft?.due ?? member.due,
      questions,
      mood: draft?.mood ?? "",
      workload: draft?.workload ?? "",
      support: draft?.support ?? false,
      answers: questions.map((_, i) => draft?.answers[i] ?? ""),
    };
  });

  function save(submit: boolean) {
    setError("");
    startTransition(async () => {
      try {
        const result = await checkInAction({
          type: "save",
          submit,
          ...form,
          answers: form.answers.map((a) => a.trim()),
        });
        if (result.error) return setError(result.error);
        router.refresh();
        close(
          result.success ||
            (submit ? `Check-in sent to ${manager}.` : "Draft saved. Only you can see it."),
        );
      } catch {
        setError("Couldn’t save your check-in. Please try again.");
      }
    });
  }

  function preview() {
    if (!form.mood || !form.workload)
      return setError("Choose your mood and workload before submitting.");
    if (form.answers.some((a) => !a.trim()))
      return setError("Answer each question before submitting.");
    setError("");
    setReview(true);
  }

  return (
    <TimeDialog
      key={String(review)}
      title={review ? "Review answers" : "Your check-in"}
      close={() => close()}
      busy={pending}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!pending) {
            if (review) save(true);
            else preview();
          }
        }}
      >
        <fieldset disabled={pending} className="ci-form">
          <small>
            {period(form)} ·{" "}
            {review ? `Ready to share with ${manager}` : `Shared with ${manager} on submission`}
          </small>
          {review ? (
            <Answers entry={form} />
          ) : (
            <>
              <Choices
                title="How are you feeling?"
                items={moods}
                value={form.mood}
                change={(mood) => setForm({ ...form, mood })}
              />
              <Choices
                title="How is your workload?"
                items={workloads}
                value={form.workload}
                change={(workload) => setForm({ ...form, workload })}
              />
              {form.questions.map((question, i) => (
                <label key={i} className="tl-field">
                  {question}
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={form.answers[i]}
                    onChange={(event) => {
                      const answers = [...form.answers];
                      answers[i] = event.target.value;
                      setForm({ ...form, answers });
                    }}
                  />
                </label>
              ))}
              <label className="ci-support">
                <input
                  type="checkbox"
                  checked={form.support}
                  onChange={(event) => setForm({ ...form, support: event.target.checked })}
                />
                I’d like help from my manager
              </label>
            </>
          )}
          {error && (
            <p className="tl-error" role="alert">
              {error}
            </p>
          )}
          <div className="ed-buttons">
            <button
              type="button"
              className="tl-outline"
              onClick={() => {
                if (review) {
                  setError("");
                  setReview(false);
                } else save(false);
              }}
            >
              {review ? "Edit" : pending ? "Saving…" : "Save draft"}
            </button>
            <button type="submit" className="tl-primary">
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              >
                <path d={review ? "m2 9 20-7-7 20-4-9-9-4Zm9 4L22 2" : "M3 12h17m-7-7 7 7-7 7"} />
              </svg>
              {review ? (pending ? "Submitting…" : "Submit check-in") : "Review answers"}
            </button>
          </div>
        </fieldset>
      </form>
    </TimeDialog>
  );
}

export function EmployeeCheckIns({ data }: { data: CheckInData }) {
  const [dialog, setDialog] = useState<"compose" | CheckInEntry | null>(null);
  const [notice, setNotice] = useState("");
  const { manager, settings, goal, today } = data;
  const member = data.members[0];
  const current = member?.current;
  const open = !current || current.status === "draft";
  const disabled = !member || !manager || !settings.enabled;
  const due = current?.due ?? member?.due;
  const status = !open
    ? labels[current.status]
    : !settings.enabled
      ? "Paused"
      : !manager
        ? "No manager"
        : current
          ? "Draft"
          : due && due < today
            ? "Overdue"
            : due === today
              ? "Due today"
              : "Scheduled";
  const history = member?.history.filter((entry) => entry.id !== current?.id) ?? [];
  return (
    <CheckInPage data={data}>
      {notice && (
        <p className="tl-wide ci-message" role="status">
          {notice}
        </p>
      )}
      <div className="tl-rail">
        {member ? (
          <section className="tl-card ci-hero">
            <ConversationArt />
            <span className="ci-tag" data-status={status}>
              {status}
            </span>
            <h2>{open ? "Your check-in" : `${checkInDate(current.due, false)} check-in`}</h2>
            <p>
              {settings.frequency.charAt(0).toUpperCase() + settings.frequency.slice(1)} ·{" "}
              {period(current ?? member)}
            </p>
            {manager ? (
              <div className="ci-person">
                <span aria-hidden>
                  {manager.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()}
                </span>
                <div>
                  With <b>{manager.name}</b>
                  <small>Manager</small>
                </div>
              </div>
            ) : (
              <p>No manager assigned.</p>
            )}
            <button
              type="button"
              className="tl-primary"
              disabled={open && disabled}
              onClick={() => {
                setNotice("");
                setDialog(open ? "compose" : current);
              }}
            >
              {open ? (
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                >
                  <path d="M3 21l1-5L17 3a3 3 0 0 1 4 4L8 20zM14 6l4 4m-6 11h9" />
                </svg>
              ) : (
                <ChevronRight />
              )}
              {open
                ? current
                  ? "Continue draft"
                  : "Start check-in"
                : current.status === "completed"
                  ? "Read feedback"
                  : "View submission"}
            </button>
          </section>
        ) : (
          <DetailCard title="Your check-in">
            <small>No check-in is available.</small>
          </DetailCard>
        )}
        <DetailCard title="Check-in history">
          {!history.length && <small>No previous check-ins.</small>}
          {history.map((entry) => (
            <button
              type="button"
              className="ci-line"
              key={entry.id}
              onClick={() => setDialog(entry)}
            >
              <span className="ci-mark">
                <svg
                  aria-hidden
                  width="22"
                  height="22"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <path d="m2 12 5 5L18 6m-7 9 2 2 9-9" />
                </svg>
              </span>
              <span>
                <b className="ci-excerpt">
                  {entry.status === "legacy" ? entry.author : entry.answers[0] || "Check-in"}
                </b>
                <small>{checkInDate(entry.due)}</small>
              </span>
              <span className="ci-tag">{labels[entry.status]}</span>
              <ChevronRight className="size-4" />
            </button>
          ))}
        </DetailCard>
      </div>
      <div className="tl-rail">
        <TaskCard data={data} />
        <DetailCard title="Current goal">
          {goal ? (
            <>
              <div className="tl-head">
                <b>{goal.name}</b>
                <b>{goal.progress}%</b>
              </div>
              <progress
                className="ci-progress"
                aria-label={goal.name}
                max={100}
                value={goal.progress}
              />
              {goal.due && <small>By {checkInDate(goal.due)}</small>}
            </>
          ) : (
            <small>No current goal.</small>
          )}
        </DetailCard>
        <DetailCard>
          <div className="ci-private">
            <svg
              aria-hidden
              width="18"
              height="18"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <rect x="4" y="10" width="16" height="12" rx="2" />
              <path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v3" />
            </svg>
            <div>
              <b>Private conversation</b>
              <p>
                Only you and your manager can read your responses. HR sees completion totals, not
                your notes.
              </p>
            </div>
          </div>
        </DetailCard>
      </div>
      {dialog === "compose"
        ? !disabled && (
            <Compose
              member={member}
              template={settings.questions}
              manager={manager.name}
              close={(message) => {
                setDialog(null);
                setNotice(message ?? "");
              }}
            />
          )
        : dialog && <ReadEntry entry={dialog} close={() => setDialog(null)} />}
    </CheckInPage>
  );
}
