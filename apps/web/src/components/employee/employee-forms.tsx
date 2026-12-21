"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { submitCustomForm } from "@/app/(employee)/employee/forms/actions";
import type { FormSubmissionRow, SavedForm } from "@/lib/forms/custom-forms";
import { ArrowRight, ChevronRight, FileCheck2 } from "./workplace";
import { HistoryFilter, Status, TimeDialog } from "./time-leave";
import { formatDateTime } from "./employee-shared";

const url = (id: string) => `/employee/forms?form=${encodeURIComponent(id)}`;

function Request({ form }: { form: SavedForm }) {
  const [review, setReview] = useState<FormData | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState(
    async (prev: Awaited<ReturnType<typeof submitCustomForm>>, data: FormData) => {
      const result = await submitCustomForm(prev, data);
      if (result.success) ref.current?.reset();
      return result;
    },
    {},
  );
  return (
    <form
      ref={ref}
      className="tl-card tl-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending && !review) setReview(new FormData(e.currentTarget));
      }}
    >
      <h2>{form.name}</h2>
      <input type="hidden" name="formId" value={form.id} />
      {form.fields.length ? (
        <small>
          {form.fields.every((f) => f.required)
            ? "All fields are required."
            : "Optional fields are marked."}
        </small>
      ) : (
        <p>No fields have been published for this form.</p>
      )}
      <fieldset disabled={pending} className="tl-split min-w-0">
        {form.fields.map((f) => (
          <label key={f.id} className="tl-field">
            <span>
              {f.label} {!f.required && <small>(optional)</small>}
            </span>
            {f.fieldType === "boolean" ? (
              <span className="tl-row min-h-11">
                <input
                  id={`answer-${f.key}`}
                  name={`answer.${f.key}`}
                  required={f.required}
                  type="checkbox"
                  value="true"
                  style={{ width: 18, height: 18, accentColor: "var(--green)" }}
                />
                Yes
              </span>
            ) : (
              <input
                id={`answer-${f.key}`}
                name={`answer.${f.key}`}
                required={f.required}
                type={
                  f.fieldType === "number" ? "number" : f.fieldType === "date" ? "date" : "text"
                }
                step={f.fieldType === "number" ? "any" : undefined}
              />
            )}
          </label>
        ))}
      </fieldset>
      {!pending && state.error && (
        <p role="alert" className="tl-error">
          {state.error}
        </p>
      )}
      {!pending && state.success && (
        <p role="status" className="tl-calc">
          {state.success}
        </p>
      )}
      <div className="tl-submit">
        <button className="tl-primary" disabled={pending || !form.fields.length}>
          {pending ? "Submitting…" : "Review form"}
          <ArrowRight />
        </button>
      </div>
      {review && (
        <TimeDialog title={form.name} close={() => setReview(null)}>
          {form.fields.map((f) => (
            <div key={f.id}>
              <small>{f.label}</small>
              <p>
                {f.fieldType === "boolean"
                  ? review.has(`answer.${f.key}`)
                    ? "Yes"
                    : "Unchecked"
                  : String(review.get(`answer.${f.key}`) || "—")}
              </p>
            </div>
          ))}
          <div className="tl-actions">
            <button type="button" className="tl-outline" onClick={() => setReview(null)}>
              Edit
            </button>
            <button
              type="button"
              className="tl-primary"
              onClick={() => {
                startTransition(() => dispatch(review));
                setReview(null);
              }}
            >
              Submit for approval
            </button>
          </div>
        </TimeDialog>
      )}
    </form>
  );
}

export function EmployeeForms({
  forms,
  submissions,
  requestedId,
}: {
  forms: SavedForm[];
  submissions: FormSubmissionRow[];
  requestedId?: string;
}) {
  const router = useRouter();
  const selected = forms.find((f) => f.id === requestedId) ?? forms[0];
  const [filter, setFilter] = useState("");
  const [detail, setDetail] = useState<FormSubmissionRow | null>(null);
  const visible = submissions.filter((s) => !filter || s.status === filter);
  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div>
          <h1>Forms</h1>
          <p>Choose an HR form and track its approval.</p>
        </div>
      </div>
      {!selected ? (
        <p className="tl-wide tl-card tl-empty">No forms yet. Forms from HR will appear here.</p>
      ) : (
        <>
          <div className="grid min-w-0 content-start gap-4">
            {forms.length > 1 && (
              <label className="tl-field wp-form-picker">
                Choose a form
                <select value={selected.id} onChange={(e) => router.push(url(e.target.value))}>
                  {forms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Request form={selected} key={selected.id} />
          </div>
          <div className="tl-rail">
            <section className="tl-card tl-desktop">
              <h2>Available forms</h2>
              {forms.map((f) => (
                <Link
                  key={f.id}
                  href={url(f.id)}
                  className="wp-task"
                  aria-current={f === selected ? "page" : undefined}
                >
                  <span className="wp-icon">
                    <FileCheck2 />
                  </span>
                  <span>
                    <b>{f.name}</b>
                    <small>
                      {f.fields.length} {f.fields.length === 1 ? "field" : "fields"}
                    </small>
                  </span>
                  <ChevronRight />
                </Link>
              ))}
            </section>
            <section className="tl-card wp-progress">
              <p>
                Review your answers before sending. You can follow the approval status in My
                submissions.
              </p>
            </section>
          </div>
        </>
      )}
      <section className="tl-card tl-wide tl-history">
        <div className="tl-head flex-wrap">
          <h2>My submissions</h2>
          <HistoryFilter
            values={submissions.map((s) => s.status)}
            value={filter}
            onChange={setFilter}
          />
        </div>
        {visible.map((s) => (
          <button key={s.id} className="wp-task" onClick={() => setDetail(s)}>
            <span className="wp-icon">
              <FileCheck2 />
            </span>
            <span className="flex-1">
              <b>{s.formName}</b>
              <small>{formatDateTime(s.createdAt)}</small>
            </span>
            <Status value={s.status} />
            <ChevronRight />
          </button>
        ))}
        {!visible.length && (
          <p className="tl-empty">{filter ? "No matching submissions." : "No submissions yet."}</p>
        )}
      </section>
      {detail && (
        <TimeDialog title={detail.formName} close={() => setDetail(null)}>
          <Status value={detail.status} />
          <p>{formatDateTime(detail.createdAt)}</p>
          {Object.entries(detail.values).map(([key, value]) => (
            <div key={key}>
              <small>
                {forms.find((f) => f.id === detail.formId)?.fields.find((f) => f.key === key)
                  ?.label ?? key}
              </small>
              <p>{value || "—"}</p>
            </div>
          ))}
        </TimeDialog>
      )}
    </div>
  );
}
