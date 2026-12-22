"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { DetailCard } from "@/components/employee/detail";
import { TimeDialog } from "@/components/employee/time-leave";
import { ArrowRight, FileCheck2 } from "@/components/employee/workplace";
import { ChevronLeft, FileText, Paperclip, X } from "@/components/portal/product-icons";
import { submitForm, withdrawSubmission } from "@/lib/forms/actions";
import {
  FILE_HINT,
  FILE_MAX_BYTES,
  FILE_TYPES,
  type Answer,
  type EmployeeFormsData,
  type Field,
  type FormSummary,
  type MySubmission,
  type SubmissionStatus,
} from "@/lib/forms/types";
import {
  AnswerList,
  Chip,
  fileSize,
  formDate,
  FormsPage,
  ModeTag,
  Tip,
  useFormAction,
} from "./shared";

const BASE = "/employee/forms";
const tabs: [string, string][] = [
  ["Available forms", BASE],
  ["My submissions", `${BASE}?tab=mine`],
];
const filters: ("All" | SubmissionStatus)[] = [
  "All",
  "Pending",
  "Approved",
  "Rejected",
  "Saved",
  "Withdrawn",
];

export function EmployeeForms({
  data,
  tab,
  formId,
}: {
  data: EmployeeFormsData;
  tab: "available" | "mine";
  formId?: string;
}) {
  const action = useFormAction();
  const form = formId ? data.forms.find((item) => item.id === formId) : undefined;

  return (
    <FormsPage
      title="Forms"
      subtitle="Fill in HR forms and follow their approval."
      tabs={tabs}
      current={form ? "" : tab === "mine" ? "My submissions" : "Available forms"}
      notice={action.notice}
    >
      {action.error && (
        <p className="tl-wide tl-error" role="alert">
          {action.error}
        </p>
      )}
      {formId && !form ? (
        <div className="tl-wide">
          <DetailCard>
            <p className="tl-empty">
              This form is no longer available.{" "}
              <Link className="tl-link inline-flex" href={BASE}>
                See available forms
              </Link>
            </p>
          </DetailCard>
        </div>
      ) : form ? (
        <FillForm key={form.id} form={form} action={action} />
      ) : tab === "mine" ? (
        <Submissions submissions={data.submissions} action={action} />
      ) : (
        <Available data={data} />
      )}
    </FormsPage>
  );
}

function Available({ data }: { data: EmployeeFormsData }) {
  const count = (status: SubmissionStatus) =>
    data.submissions.filter((item) => item.status === status).length;
  return (
    <>
      <div className="tl-rail">
        <DetailCard title="Available forms">
          {data.forms.length ? (
            data.forms.map((form) => (
              <div className="lr-row" key={form.id}>
                <span className="fm-icon" aria-hidden>
                  <FileCheck2 />
                </span>
                <div className="lr-main">
                  <b>{form.name}</b>
                  {form.description && <small>{form.description}</small>}
                  <span className="fm-meta">
                    <ModeTag mode={form.approvalMode} />
                    <small>
                      {form.fields.length} {form.fields.length === 1 ? "question" : "questions"}
                    </small>
                  </span>
                </div>
                <Link className="tl-outline" href={`${BASE}?form=${form.id}`}>
                  Fill in
                </Link>
              </div>
            ))
          ) : (
            <p className="tl-empty">No forms yet. Forms from HR will appear here.</p>
          )}
        </DetailCard>
      </div>
      <div className="tl-rail">
        <DetailCard title="My submissions" highlight>
          <div className="lr-counts">
            {(["Pending", "Approved", "Saved"] as const).map((status) => (
              <div key={status}>
                <strong>{count(status)}</strong>
                {status}
              </div>
            ))}
          </div>
        </DetailCard>
        <Tip title="Your answers are private">
          Only HR and the people approving your request can see what you submit.
        </Tip>
      </div>
    </>
  );
}

function readAnswers(form: FormSummary, data: FormData): Record<string, Answer> {
  const values: Record<string, Answer> = {};
  for (const field of form.fields) {
    if (field.fieldType === "multi") {
      const picked = data.getAll(`answer.${field.key}`).map(String);
      if (picked.length) values[field.key] = picked;
    } else if (field.fieldType === "file") {
      const file = data.get(`file.${field.key}`);
      if (file instanceof File && file.size) values[field.key] = file.name;
    } else if (field.fieldType === "boolean") {
      values[field.key] = data.has(`answer.${field.key}`) ? "true" : "false";
    } else {
      const value = String(data.get(`answer.${field.key}`) ?? "").trim();
      if (value) values[field.key] = value;
    }
  }
  return values;
}

function FillForm({
  form,
  action,
}: {
  form: FormSummary;
  action: ReturnType<typeof useFormAction>;
}) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [review, setReview] = useState<FormData | null>(null);

  function openReview() {
    const element = ref.current!;
    if (!element.reportValidity()) return;
    const data = new FormData(element);
    for (const field of form.fields) {
      if (!field.required) continue;
      const missing =
        field.fieldType === "multi"
          ? !data.getAll(`answer.${field.key}`).length
          : field.fieldType === "file"
            ? !(data.get(`file.${field.key}`) as File | null)?.size
            : false;
      if (missing) return action.setError(`${field.label} is required.`);
    }
    action.setError("");
    setReview(data);
  }

  return (
    <>
      <Link className="tl-outline tl-wide w-fit" href={BASE}>
        <ChevronLeft /> Back to forms
      </Link>
      <div className="tl-rail">
        <DetailCard>
          <form
            ref={ref}
            className="fm-form lr-form"
            onSubmit={(event) => {
              event.preventDefault();
              openReview();
            }}
          >
            <div>
              <h2>{form.name}</h2>
              {form.description && <p className="fm-desc">{form.description}</p>}
            </div>
            <fieldset className="fm-form" disabled={action.busy}>
              {form.fields.map((field) => (
                <FieldInput key={field.id} field={field} onError={action.setError} />
              ))}
            </fieldset>
            <div className="tl-actions">
              <button className="tl-primary" disabled={action.busy}>
                <ArrowRight /> Review answers
              </button>
            </div>
          </form>
        </DetailCard>
      </div>
      <div className="tl-rail">
        {form.approvalMode === "approval" ? (
          <Tip title="Needs approval">
            After you submit, it goes through the approval workflow. You’ll get a notification when
            it’s approved or rejected. You can withdraw it while it’s pending.
          </Tip>
        ) : (
          <Tip title="Record only">
            Your answers are saved to your record straight away. No approval needed.
          </Tip>
        )}
      </div>
      {review && (
        <TimeDialog title={`Review: ${form.name}`} busy={action.busy} close={() => setReview(null)}>
          <div className="lr-reader">
            <p>Check your answers before you send them.</p>
            <AnswerList fields={form.fields} values={readAnswers(form, review)} />
            {action.error && (
              <p className="tl-error" role="alert">
                {action.error}
              </p>
            )}
            <div className="tl-actions">
              <button
                type="button"
                className="tl-outline"
                disabled={action.busy}
                onClick={() => setReview(null)}
              >
                Edit answers
              </button>
              <button
                type="button"
                className="tl-primary"
                disabled={action.busy}
                onClick={() =>
                  action.run(
                    () => submitForm(review),
                    () => {
                      setReview(null);
                      router.push(`${BASE}?tab=mine`);
                    },
                  )
                }
              >
                {action.busy
                  ? "Submitting…"
                  : form.approvalMode === "approval"
                    ? "Submit for approval"
                    : "Submit"}
              </button>
            </div>
          </div>
        </TimeDialog>
      )}
    </>
  );
}

function FieldInput({ field, onError }: { field: Field; onError: (message: string) => void }) {
  const name = `answer.${field.key}`;
  const label = (
    <span className="fm-label">
      {field.label} {!field.required && <small>(optional)</small>}
    </span>
  );
  const help = field.help && <small className="fm-help">{field.help}</small>;

  if (field.fieldType === "multi" || field.fieldType === "boolean" || field.fieldType === "file") {
    return (
      <div
        className="tl-field"
        role={field.fieldType === "multi" ? "group" : undefined}
        aria-label={field.label}
      >
        {label}
        {field.fieldType === "multi" ? (
          <div className="fm-choices">
            {field.options.map((option) => (
              <label key={option}>
                <input type="checkbox" name={name} value={option} /> {option}
              </label>
            ))}
          </div>
        ) : field.fieldType === "boolean" ? (
          <label className="lr-switch">
            <input type="checkbox" name={name} value="true" required={field.required} /> Yes
          </label>
        ) : (
          <FileInput field={field} onError={onError} />
        )}
        {field.fieldType === "file" ? (
          <small className="fm-help">{field.help || FILE_HINT}</small>
        ) : (
          help
        )}
      </div>
    );
  }

  return (
    <label className="tl-field">
      {label}
      {field.fieldType === "long" ? (
        <textarea name={name} rows={4} maxLength={5000} required={field.required} />
      ) : field.fieldType === "select" ? (
        <select name={name} required={field.required} defaultValue="">
          <option value="" disabled={field.required}>
            Choose…
          </option>
          {field.options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          required={field.required}
          type={
            field.fieldType === "number" ? "number" : field.fieldType === "date" ? "date" : "text"
          }
          step={field.fieldType === "number" ? "any" : undefined}
          maxLength={field.fieldType === "text" ? 500 : undefined}
        />
      )}
      {help}
    </label>
  );
}

function FileInput({ field, onError }: { field: Field; onError: (message: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const clear = () => {
    if (ref.current) ref.current.value = "";
    setFile(null);
  };
  return (
    <>
      <input
        ref={ref}
        id={`file-${field.key}`}
        className="fm-file-input"
        type="file"
        name={`file.${field.key}`}
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null;
          if (picked && (picked.size > FILE_MAX_BYTES || !FILE_TYPES.includes(picked.type))) {
            onError(`${field.label} must be a PDF, JPG or PNG up to 5 MB.`);
            clear();
            return;
          }
          onError("");
          setFile(picked);
        }}
      />
      {file ? (
        <div className="fm-file">
          <FileText />
          <span>
            <b>{file.name}</b>
            <small>{fileSize(file.size)}</small>
          </span>
          <button
            type="button"
            className="lr-icon"
            aria-label={`Remove ${file.name}`}
            onClick={clear}
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <label className="tl-outline fm-upload" htmlFor={`file-${field.key}`}>
          <Paperclip className="size-4" /> Choose file
        </label>
      )}
    </>
  );
}

function Submissions({
  submissions,
  action,
}: {
  submissions: MySubmission[];
  action: ReturnType<typeof useFormAction>;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const open = submissions.find((item) => item.id === openId) ?? null;
  const present = filters.filter(
    (item) => item === "All" || submissions.some((submission) => submission.status === item),
  );
  const visible = submissions.filter((item) => filter === "All" || item.status === filter);

  return (
    <div className="tl-wide">
      <DetailCard title="My submissions">
        {present.length > 2 && (
          <div className="lr-filters">
            {present.map((item) => (
              <button key={item} aria-pressed={item === filter} onClick={() => setFilter(item)}>
                {item}
              </button>
            ))}
          </div>
        )}
        {visible.length ? (
          visible.map((item) => (
            <div className="lr-row" key={item.id}>
              <span className="fm-icon" aria-hidden>
                <FileCheck2 />
              </span>
              <div className="lr-main">
                <b>{item.formName}</b>
                <small>Submitted {formDate(item.submittedAt)}</small>
              </div>
              <Chip status={item.status} />
              <button className="tl-outline" onClick={() => setOpenId(item.id)}>
                View
              </button>
            </div>
          ))
        ) : (
          <p className="tl-empty">
            {submissions.length ? "No submissions here." : "No submissions yet."}
          </p>
        )}
      </DetailCard>
      {open && (
        <TimeDialog title={open.formName} busy={action.busy} close={() => setOpenId(null)}>
          <div className="lr-reader">
            <div className="lr-split">
              <Chip status={open.status} />
              <ModeTag mode={open.approvalMode} />
            </div>
            {open.status === "Saved" ? (
              <p className="lr-note">Saved to your record on {formDate(open.submittedAt)}.</p>
            ) : (
              <ol className="fm-steps">
                <li data-done>Submitted · {formDate(open.submittedAt)}</li>
                <li data-done={open.status !== "Pending" || undefined}>
                  {open.status === "Pending"
                    ? "Waiting for approval"
                    : open.status === "Withdrawn"
                      ? "Withdrawn by you"
                      : `${open.status}${open.decidedAt ? ` · ${formDate(open.decidedAt)}` : ""}`}
                </li>
              </ol>
            )}
            {open.note && (
              <p className="lr-note">
                <b>Approver’s note:</b> {open.note}
              </p>
            )}
            <AnswerList fields={open.fields} values={open.values} />
            {action.error && (
              <p className="tl-error" role="alert">
                {action.error}
              </p>
            )}
            <div className="tl-actions">
              <button type="button" className="tl-outline" onClick={() => setOpenId(null)}>
                Close
              </button>
              {open.status === "Pending" && (
                <button
                  type="button"
                  className="tl-outline"
                  data-danger
                  disabled={action.busy}
                  onClick={() => {
                    if (!window.confirm("Withdraw this request? The approval will be cancelled."))
                      return;
                    action.run(
                      () => withdrawSubmission(open.id),
                      () => setOpenId(null),
                    );
                  }}
                >
                  Withdraw request
                </button>
              )}
            </div>
          </div>
        </TimeDialog>
      )}
    </div>
  );
}
