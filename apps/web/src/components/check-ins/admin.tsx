"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DetailCard } from "@/components/employee/detail";
import { TimeDialog } from "@/components/employee/time-leave";
import { Check, ChevronRight, Clock } from "@/components/portal/product-icons";
import { checkInAction } from "@/lib/performance/check-in-actions";
import type { CheckInData, Schedule } from "@/lib/performance/check-in-types";
import { CheckInPage } from "./shared";
import "./controls.css";

function percentage(completed: number, total: number) {
  return total ? `${Math.round((completed / total) * 100)}%` : "—";
}

function Completion({ departments }: Pick<CheckInData, "departments">) {
  const total = departments.reduce((sum, department) => sum + department.total, 0);
  const completed = departments.reduce((sum, department) => sum + department.completed, 0);
  return (
    <>
      <div className="tl-rail cic-controls">
        <DetailCard title="Completion by department">
          <small>Employees whose current check-in is complete</small>
          {!departments.length && <p className="tl-empty">No departments to report yet.</p>}
          {departments.map((department) => (
            <div className="cic-department" key={department.name}>
              <div className="tl-head">
                <b>{department.name}</b>
                <span>
                  {department.completed} of {department.total} ·{" "}
                  {percentage(department.completed, department.total)}
                </span>
              </div>
              <progress
                aria-label={`${department.name} completed reviews`}
                max={department.total || 1}
                value={department.completed}
              />
            </div>
          ))}
        </DetailCard>
      </div>
      <div className="tl-rail cic-controls">
        <DetailCard title="Organisation completion" highlight>
          <div className="cic-counts">
            <div>
              <strong>{percentage(completed, total)}</strong>
              {completed} of {total} completed
            </div>
            <div>
              <strong>{total - completed}</strong>Outstanding
            </div>
          </div>
        </DetailCard>
        <DetailCard>
          <div className="cic-tip">
            <svg aria-hidden viewBox="0 0 24 24">
              <path d="M12 2 4 5v7q0 7 8 10 8-3 8-10V5zM8 12l3 3 5-6" />
            </svg>
            <div>
              <b>Aggregate reporting only</b>
              <p>Individual answers, moods and manager feedback are not shown to HR.</p>
            </div>
          </div>
        </DetailCard>
      </div>
    </>
  );
}

function Settings({ settings }: { settings: Schedule }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [editing, setEditing] = useState<number>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { questions } = settings;

  function edit(index?: number) {
    setEditing(index);
    setError("");
    setNotice("");
  }

  function save(next: Schedule) {
    setError("");
    setNotice("");
    start(async () => {
      try {
        const result = await checkInAction({ type: "settings", settings: next });
        if (result.error) return setError(result.error);
        setEditing(undefined);
        setNotice(result.success ?? "Check-in settings saved.");
        router.refresh();
      } catch {
        setError("Could not save check-in settings. Please try again.");
      }
    });
  }

  return (
    <>
      {notice && (
        <div role="status" className="tl-wide tl-calc">
          {notice}
        </div>
      )}
      <div className="tl-rail cic-controls">
        <DetailCard title="Schedule">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              const reminder = fields.get("reminder");
              save({
                enabled,
                questions,
                frequency: fields.get("frequency") as Schedule["frequency"],
                reminderDays: reminder === "off" ? null : (Number(reminder) as 0 | 1 | 2),
              });
            }}
          >
            <fieldset disabled={busy}>
              <div className="tl-head">
                <b>Enable check-ins</b>
                <button
                  type="button"
                  className="cic-switch"
                  role="switch"
                  aria-label="Enable check-ins"
                  aria-checked={enabled}
                  onClick={() => setEnabled(!enabled)}
                />
              </div>
              <div className="cic-form">
                <label className="tl-field">
                  Frequency
                  <select name="frequency" defaultValue={settings.frequency}>
                    <option value="weekly">Weekly</option>
                    <option value="fortnightly">Fortnightly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </label>
                <label className="tl-field">
                  In-app reminder
                  <select name="reminder" defaultValue={settings.reminderDays ?? "off"}>
                    <option value="off">Off</option>
                    <option value="0">On the due date</option>
                    <option value="1">1 day before</option>
                    <option value="2">2 days before</option>
                  </select>
                </label>
              </div>
              {error && editing === undefined && (
                <div role="alert" className="tl-error">
                  {error}
                </div>
              )}
              <div className="ed-buttons">
                <button className="tl-primary">
                  <Check /> Save settings
                </button>
              </div>
            </fieldset>
          </form>
        </DetailCard>
      </div>
      <div className="tl-rail cic-controls">
        <DetailCard title="Check-in questions">
          {questions.map((question, index) => (
            <button
              className="tl-note cic-line"
              key={index}
              disabled={busy}
              onClick={() => edit(index)}
            >
              <span className="cic-pencil">
                <svg aria-hidden viewBox="0 0 24 24">
                  <path d="m3 17 14-14a3 3 0 0 1 4 4L7 21l-5 1zM15 5l4 4M12 21h10" />
                </svg>
              </span>
              <b>{question}</b>
              <ChevronRight />
            </button>
          ))}
          <div className="ed-buttons">
            <button
              className="tl-outline"
              disabled={busy || questions.length >= 10}
              onClick={() => edit(questions.length)}
            >
              + Add question
            </button>
          </div>
        </DetailCard>
        <DetailCard>
          <div className="cic-tip">
            <Clock />
            <div>
              <b>Changes apply to new forms</b>
              <p>Saved drafts and previous responses keep their original questions.</p>
            </div>
          </div>
        </DetailCard>
      </div>
      {editing !== undefined && (
        <TimeDialog
          title={editing === questions.length ? "Add question" : "Edit question"}
          busy={busy}
          close={() => edit()}
        >
          <form
            className="cic-form"
            onSubmit={(event) => {
              event.preventDefault();
              const question = String(new FormData(event.currentTarget).get("question")).trim();
              if (!question) return setError("Enter a question.");
              const next = [...questions];
              next[editing] = question;
              // Question edits must not apply unsaved schedule changes.
              save({ ...settings, questions: next });
            }}
          >
            <label className="tl-field">
              Question
              <textarea
                name="question"
                required
                maxLength={160}
                rows={3}
                disabled={busy}
                defaultValue={questions[editing] ?? ""}
              />
            </label>
            {error && (
              <div role="alert" className="tl-error">
                {error}
              </div>
            )}
            <div className="tl-actions">
              {editing < questions.length && questions.length > 1 && (
                <button
                  type="button"
                  className="tl-outline"
                  disabled={busy}
                  onClick={() =>
                    save({ ...settings, questions: questions.filter((_, i) => i !== editing) })
                  }
                >
                  Remove question
                </button>
              )}
              <button type="button" className="tl-outline" disabled={busy} onClick={() => edit()}>
                Cancel
              </button>
              <button className="tl-primary" disabled={busy}>
                Save question
              </button>
            </div>
          </form>
        </TimeDialog>
      )}
    </>
  );
}

export function AdminCheckIns({ data, completion }: { data: CheckInData; completion: boolean }) {
  return (
    <CheckInPage data={data} completion={completion}>
      {completion ? (
        <Completion departments={data.departments} />
      ) : (
        <Settings settings={data.settings} />
      )}
    </CheckInPage>
  );
}
