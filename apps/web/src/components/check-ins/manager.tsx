"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DetailCard } from "@/components/employee/detail";
import { TimeDialog } from "@/components/employee/time-leave";
import { Bell, Check, ChevronRight } from "@/components/portal/product-icons";
import { checkInAction } from "@/lib/performance/check-in-actions";
import type {
  CheckInCommand,
  CheckInData,
  CheckInEntry,
  CheckInMember,
} from "@/lib/performance/check-in-types";
import { CheckInPage, TaskCard } from "./shared";
import "./controls.css";

const filters = ["Everyone", "To review", "Overdue"] as const;
const dates = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const date = (value: string) => dates.format(new Date(value));
const pending = (entry: CheckInEntry | null) =>
  entry?.status === "submitted" || entry?.status === "in_review";

function status(member: CheckInMember, data: CheckInData) {
  switch (member.current?.status) {
    case "submitted":
      return "Submitted";
    case "in_review":
      return "In review";
    case "completed":
      return "Completed";
    default:
      return !data.settings.enabled ? "Paused" : member.due < data.today ? "Overdue" : "Scheduled";
  }
}

function Responses({ entry }: { entry: CheckInEntry }) {
  if (entry.status === "legacy")
    return (
      <>
        <b>{entry.author}</b>
        <p>{entry.answers[0]}</p>
      </>
    );
  return (
    <>
      <div className="cic-tags">
        {entry.mood && <span className="cic-chip">{entry.mood}</span>}
        {entry.workload && <span className="cic-chip">{entry.workload} workload</span>}
      </div>
      {entry.support && <div className="tl-calc">Manager support requested</div>}
      {entry.questions.map((question, index) => (
        <div key={index}>
          <b>{question}</b>
          <p>{entry.answers[index] || "—"}</p>
        </div>
      ))}
      {entry.status === "completed" && (
        <div>
          <b>Manager feedback</b>
          <p>{entry.feedback || "—"}</p>
        </div>
      )}
      {entry.tasks.map((task) => (
        <div key={task.id}>
          <b>{task.text}</b>
          <div>
            <small>
              {task.owner.name} · {task.done ? "Completed" : `Due ${date(task.due)}`}
            </small>
          </div>
        </div>
      ))}
    </>
  );
}

function History({ member }: { member: CheckInMember }) {
  const entries = member.history.filter(
    (entry) =>
      entry.id !== member.current?.id &&
      (entry.status === "completed" || entry.status === "legacy"),
  );
  if (!entries.length) return null;
  return (
    <details className="cic-history">
      <summary>Check-in history ({entries.length})</summary>
      {entries.map((entry) => (
        <details key={entry.id}>
          <summary>
            {date(entry.due)} · {entry.status === "legacy" ? entry.author : "Completed"}
          </summary>
          <div className="cic-form">
            <Responses entry={entry} />
          </div>
        </details>
      ))}
    </details>
  );
}

export function ManagerCheckIns({ data }: { data: CheckInData }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof filters)[number]>("Everyone");
  const [selected, setSelected] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, start] = useTransition();
  const team = data.members.map((member) => ({ member, label: status(member, data) }));
  const reviews = team.filter(({ member }) => pending(member.current));
  const overdue = team.filter(({ label }) => label === "Overdue");
  const recipients = team.filter(({ label }) => label === "Overdue" || label === "Scheduled");
  const firstRecipient = overdue[0] ?? recipients[0];
  const visible = filter === "Everyone" ? team : filter === "To review" ? reviews : overdue;
  const active = team.find(({ member }) => member.id === selected);
  const member = active?.member;
  const entry = member?.current;
  const reviewing = entry && pending(entry);
  const reminder = active?.label === "Scheduled" || active?.label === "Overdue";

  function open(person: CheckInMember) {
    setSelected(person.id);
    setFeedback(person.current?.feedback ?? "");
    setAdding(false);
    setError("");
    setNotice("");
  }

  function send(command: CheckInCommand) {
    setError("");
    setNotice("");
    start(async () => {
      try {
        const result = await checkInAction(command);
        if (result.error) return setError(result.error);
        if (command.type === "addTask") setAdding(false);
        else setSelected(undefined);
        setNotice(result.success ?? "Saved.");
        router.refresh();
      } catch {
        setError("Could not save this change. Please try again.");
      }
    });
  }

  return (
    <CheckInPage
      data={data}
      action={
        <button
          className="tl-primary"
          disabled={!firstRecipient}
          onClick={() => firstRecipient && open(firstRecipient.member)}
        >
          <Bell /> Send reminder
        </button>
      }
    >
      {!member && notice && (
        <div className="tl-wide tl-calc" role="status">
          {notice}
        </div>
      )}
      <div className="tl-rail cic-controls">
        <DetailCard title="Direct reports">
          <div className="tl-choice">
            {filters.map((item) => (
              <button key={item} aria-pressed={item === filter} onClick={() => setFilter(item)}>
                {item}
              </button>
            ))}
          </div>
          {visible.map(({ member: person, label }) => {
            const initials = person.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((word) => word[0])
              .join("");
            return (
              <button key={person.id} className="tl-note cic-line" onClick={() => open(person)}>
                <span className="cic-avatar" aria-hidden>
                  {initials}
                </span>
                <span>
                  <b>{person.name}</b>
                  <small>
                    {pending(person.current) && person.current?.support
                      ? "Support requested"
                      : label === "Paused"
                        ? "Check-ins paused"
                        : !person.current
                          ? person.due === data.today
                            ? "Due today"
                            : `Due ${date(person.due)}`
                          : date(person.current.due)}
                  </small>
                </span>
                <span className="cic-chip" data-status={label}>
                  {label}
                </span>
                <ChevronRight />
              </button>
            );
          })}
          {!visible.length && (
            <p className="tl-empty">
              {filter === "Everyone"
                ? "No direct reports."
                : filter === "Overdue"
                  ? "No overdue check-ins."
                  : "No check-ins to review."}
            </p>
          )}
        </DetailCard>
      </div>
      <div className="tl-rail cic-controls">
        <DetailCard title="This cycle" highlight>
          <div className="cic-counts">
            <div>
              <strong>{reviews.length}</strong>To review
            </div>
            <div>
              <strong>{overdue.length}</strong>Overdue
            </div>
            <div>
              <strong>{team.filter((item) => item.label === "Completed").length}</strong>Completed
            </div>
          </div>
        </DetailCard>
        <TaskCard data={data} />
        <DetailCard>
          <div className="cic-tip">
            <svg aria-hidden viewBox="0 0 24 24">
              <rect x="4" y="10" width="16" height="11" rx="2" />
              <path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3" />
            </svg>
            <div>
              <b>Drafts stay private</b>
              <p>Employees choose when to submit. You can respond once their answers are shared.</p>
            </div>
          </div>
        </DetailCard>
      </div>
      {member && (
        <TimeDialog
          title={
            adding ? "Add action item" : reminder ? "Send reminder" : `${member.name} · Check-in`
          }
          busy={busy}
          close={() => setSelected(undefined)}
        >
          <fieldset className="cic-form" disabled={busy}>
            {notice && (
              <div className="tl-calc" role="status">
                {notice}
              </div>
            )}
            {adding && entry ? (
              <form
                className="cic-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const fields = new FormData(event.currentTarget);
                  const text = String(fields.get("text")).trim();
                  if (!text) return setError("Enter an action.");
                  send({
                    type: "addTask",
                    id: entry.id,
                    text,
                    ownerId: String(fields.get("owner")),
                    due: String(fields.get("due")),
                  });
                }}
              >
                <label className="tl-field">
                  Action
                  <input name="text" maxLength={500} required placeholder="What needs to happen?" />
                </label>
                <label className="tl-field">
                  Owner
                  <select name="owner">
                    <option value={member.id}>{member.name}</option>
                    {data.viewer && (
                      <option value={data.viewer.id}>{data.viewer.name} (you)</option>
                    )}
                  </select>
                </label>
                <label className="tl-field">
                  Due date
                  <input type="date" name="due" required min={data.today} />
                </label>
                <small>
                  Action items are shared immediately, even while your feedback is private.
                </small>
                <div className="tl-actions">
                  <button
                    type="button"
                    className="tl-outline"
                    onClick={() => {
                      setAdding(false);
                      setError("");
                    }}
                  >
                    Back
                  </button>
                  <button className="tl-primary">Add action</button>
                </div>
              </form>
            ) : reminder ? (
              <>
                <label className="tl-field">
                  Direct report
                  <select value={member.id} onChange={(event) => setSelected(event.target.value)}>
                    {recipients.map(({ member: person }) => (
                      <option key={person.id} value={person.id}>
                        {person.name} · Due {date(person.due)}
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  Remind {member.name} to submit this check-in? They’ll receive an in-app
                  notification.
                </p>
                <div className="tl-actions">
                  <button className="tl-outline" onClick={() => setSelected(undefined)}>
                    Cancel
                  </button>
                  <button
                    className="tl-primary"
                    onClick={() => send({ type: "remind", employeeId: member.id })}
                  >
                    <Bell /> Send reminder
                  </button>
                </div>
              </>
            ) : entry && entry.status !== "draft" ? (
              <>
                <small>
                  {dates.formatRange(new Date(entry.start), new Date(entry.due))} · {active?.label}
                </small>
                <Responses entry={entry} />
                {reviewing && (
                  <>
                    <label className="tl-field">
                      Your feedback
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={feedback}
                        onChange={(event) => setFeedback(event.target.value)}
                        placeholder="Agree on a next step or offer support."
                      />
                    </label>
                    <small>
                      Save review keeps feedback private. Complete review shares it with{" "}
                      {member.name}.
                    </small>
                    <div className="tl-actions cic-review">
                      <button
                        className="tl-outline"
                        onClick={() => {
                          setAdding(true);
                          setError("");
                          setNotice("");
                        }}
                      >
                        + Add action
                      </button>
                      <button
                        className="tl-outline"
                        onClick={() =>
                          send({
                            type: "review",
                            id: entry.id,
                            feedback: feedback.trim(),
                            complete: false,
                          })
                        }
                      >
                        Save review
                      </button>
                      <button
                        className="tl-primary"
                        onClick={() =>
                          feedback.trim()
                            ? send({
                                type: "review",
                                id: entry.id,
                                feedback: feedback.trim(),
                                complete: true,
                              })
                            : setError("Write feedback to complete this review.")
                        }
                      >
                        <Check /> Complete review
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : (
              <p>Check-ins are paused.</p>
            )}
            {error && (
              <div role="alert" className="tl-error">
                {error}
              </div>
            )}
            {!adding && <History key={member.id} member={member} />}
          </fieldset>
        </TimeDialog>
      )}
    </CheckInPage>
  );
}
