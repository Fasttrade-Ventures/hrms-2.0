"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DetailCard } from "@/components/employee/detail";
import { TimeDialog } from "@/components/employee/time-leave";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Plus,
  Trash2,
  X,
} from "@/components/portal/product-icons";
import { duplicateForm, saveForm, setFormStatus } from "@/lib/forms/actions";
import {
  answerText,
  choiceTypes,
  FILE_HINT,
  fieldTypeLabel,
  fieldTypes,
  type DraftField,
  type FormDraft,
  type HrForm,
  type HrFormsData,
  type Response,
  type SubmissionStatus,
} from "@/lib/forms/types";
import {
  AnswerList,
  Chip,
  formDate,
  FormsPage,
  initials,
  ModeTag,
  Tip,
  useFormAction,
} from "./shared";

const BASE = "/hr/forms";
const tabs: [string, string][] = [
  ["Forms", BASE],
  ["Responses", `${BASE}?tab=responses`],
];
const statusLabel = { draft: "Draft", published: "Published", closed: "Closed" } as const;

export function AdminForms({
  data,
  tab,
  edit,
}: {
  data: HrFormsData;
  tab: "forms" | "responses";
  edit?: string;
}) {
  const action = useFormAction();

  if (edit) {
    const form = edit === "new" ? null : (data.forms.find((item) => item.id === edit) ?? null);
    if (edit !== "new" && !form) {
      return (
        <FormsPage title="Form builder" subtitle="" tabs={[]} current="">
          <div className="tl-wide">
            <DetailCard>
              <p className="tl-empty">
                This form no longer exists.{" "}
                <Link className="tl-link inline-flex" href={BASE}>
                  Back to forms
                </Link>
              </p>
            </DetailCard>
          </div>
        </FormsPage>
      );
    }
    return <FormBuilder key={edit} form={form} departments={data.departments} action={action} />;
  }

  return (
    <FormsPage
      title="Forms"
      subtitle="Build HR forms, choose how they’re approved and review responses."
      tabs={tabs}
      current={tab === "responses" ? "Responses" : "Forms"}
      notice={action.notice}
      action={
        <Link className="tl-primary" href={`${BASE}?edit=new`}>
          <Plus /> New form
        </Link>
      }
    >
      {action.error && (
        <p className="tl-wide tl-error" role="alert">
          {action.error}
        </p>
      )}
      {tab === "responses" ? <Responses data={data} /> : <FormList data={data} />}
    </FormsPage>
  );
}

function audienceText(form: HrForm, departments: HrFormsData["departments"]) {
  if (!form.departmentIds.length) return "All employees";
  const names = departments
    .filter((item) => form.departmentIds.includes(item.id))
    .map((item) => item.name);
  return names.length ? names.join(", ") : "Selected departments";
}

function FormList({ data }: { data: HrFormsData }) {
  const pending = data.forms.reduce((sum, form) => sum + form.pending, 0);
  const responses = data.forms.reduce((sum, form) => sum + form.responses, 0);
  return (
    <>
      <div className="tl-rail">
        <DetailCard title="Forms">
          {data.forms.length ? (
            data.forms.map((form) => (
              <div className="lr-row" key={form.id}>
                <div className="lr-main">
                  <b>{form.name}</b>
                  <small>
                    {form.fields.length} {form.fields.length === 1 ? "question" : "questions"} ·{" "}
                    {audienceText(form, data.departments)} · {form.responses}{" "}
                    {form.responses === 1 ? "response" : "responses"}
                  </small>
                  <span className="fm-meta">
                    <ModeTag mode={form.approvalMode} />
                  </span>
                </div>
                <Chip status={form.status} label={statusLabel[form.status]} />
                <Link className="tl-outline" href={`${BASE}?edit=${form.id}`}>
                  Edit
                </Link>
              </div>
            ))
          ) : (
            <p className="tl-empty">No forms yet. Create one with New form.</p>
          )}
        </DetailCard>
      </div>
      <div className="tl-rail">
        <DetailCard title="Overview" highlight>
          <div className="lr-counts">
            <div>
              <strong>{pending}</strong>Pending approval
            </div>
            <div>
              <strong>{responses}</strong>Responses
            </div>
          </div>
        </DetailCard>
        <Tip title="Closed forms keep their answers">
          Close a form to stop new submissions. Past responses stay readable and exportable.
        </Tip>
      </div>
    </>
  );
}

const blankField = (): DraftField => ({
  label: "",
  fieldType: "text",
  required: false,
  help: "",
  options: [],
});

function toDraft(form: HrForm | null): FormDraft {
  if (!form) {
    return {
      name: "",
      description: "",
      approvalMode: "approval",
      departmentIds: [],
      fields: [{ ...blankField(), required: true }],
    };
  }
  return {
    id: form.id,
    name: form.name,
    description: form.description,
    approvalMode: form.approvalMode,
    departmentIds: form.departmentIds,
    fields: form.fields.map((field) => ({
      id: field.id,
      label: field.label,
      fieldType: field.fieldType,
      required: field.required,
      help: field.help,
      options: field.options,
    })),
  };
}

function FormBuilder({
  form,
  departments,
  action,
}: {
  form: HrForm | null;
  departments: HrFormsData["departments"];
  action: ReturnType<typeof useFormAction>;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<FormDraft>(() => toDraft(form));
  const [open, setOpen] = useState<number | null>(form ? null : 0);
  const [someDepartments, setSomeDepartments] = useState(Boolean(form?.departmentIds.length));
  const locked = (form?.responses ?? 0) > 0;
  const status = form?.status ?? "draft";
  const set = (patch: Partial<FormDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const setField = (index: number, patch: Partial<DraftField>) =>
    setDraft((current) => ({
      ...current,
      fields: current.fields.map((field, i) => (i === index ? { ...field, ...patch } : field)),
    }));
  const move = (index: number, by: number) => {
    const fields = [...draft.fields];
    [fields[index], fields[index + by]] = [fields[index + by]!, fields[index]!];
    set({ fields });
    if (open === index) setOpen(index + by);
    else if (open === index + by) setOpen(index);
  };

  const hasName = Boolean(draft.name.trim());
  const hasField = draft.fields.length > 0;
  const choicesOk = draft.fields.every(
    (field) =>
      !choiceTypes.has(field.fieldType) || field.options.filter((o) => o.trim()).length >= 2,
  );

  function check(): boolean {
    if (!hasName) {
      action.setError("Enter a form name.");
      return false;
    }
    const untitled = draft.fields.findIndex((field) => !field.label.trim());
    if (untitled >= 0) {
      setOpen(untitled);
      action.setError("Give every question a label, or delete empty questions.");
      return false;
    }
    const thin = draft.fields.findIndex(
      (field) =>
        choiceTypes.has(field.fieldType) && field.options.filter((o) => o.trim()).length < 2,
    );
    if (thin >= 0) {
      setOpen(thin);
      action.setError(`"${draft.fields[thin]!.label}" needs at least two options.`);
      return false;
    }
    if (someDepartments && !draft.departmentIds.length) {
      action.setError("Choose at least one department, or make it available to all employees.");
      return false;
    }
    return true;
  }

  const payload = (): FormDraft => ({
    ...draft,
    departmentIds: someDepartments ? draft.departmentIds : [],
    fields: draft.fields.map((field) => ({
      ...field,
      options: choiceTypes.has(field.fieldType) ? field.options : [],
    })),
  });

  function save(publish: boolean) {
    if (!check()) return;
    action.run(
      async () => {
        const saved = await saveForm(payload());
        if (saved.error || !publish) return saved;
        const published = await setFormStatus(saved.id!, "published");
        return published.error ? { ...published, id: saved.id } : published;
      },
      (result) => {
        if (publish) router.push(BASE);
        else if (!draft.id && result.id) router.replace(`${BASE}?edit=${result.id}`);
      },
    );
  }

  return (
    <FormsPage
      title="Form builder"
      subtitle={form ? `Editing ${form.name}` : "New form · saved as a draft until you publish"}
      tabs={[]}
      current=""
      notice={action.notice}
    >
      <Link className="tl-outline tl-wide w-fit" href={BASE}>
        <ChevronLeft /> Back to forms
      </Link>
      <fieldset className="tl-rail" disabled={action.busy}>
        <DetailCard title="Form details">
          <div className="lr-form">
            <label className="tl-field">
              Form name
              <input
                value={draft.name}
                maxLength={120}
                placeholder="e.g. Equipment request"
                onChange={(event) => set({ name: event.target.value })}
              />
            </label>
            <label className="tl-field">
              Description
              <textarea
                rows={2}
                maxLength={1000}
                value={draft.description}
                onChange={(event) => set({ description: event.target.value })}
              />
            </label>
            <div className="tl-field">
              After someone submits
              <div className="fm-modes">
                <button
                  type="button"
                  aria-pressed={draft.approvalMode === "approval"}
                  onClick={() => set({ approvalMode: "approval" })}
                >
                  <Clock />
                  <span>
                    <b>Needs approval</b>
                    <small>Goes through the Form approval workflow</small>
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={draft.approvalMode === "record"}
                  onClick={() => set({ approvalMode: "record" })}
                >
                  <CheckCircle2 />
                  <span>
                    <b>Record only</b>
                    <small>Saved straight away</small>
                  </span>
                </button>
              </div>
            </div>
            <div className="tl-field">
              Who can fill it in
              <div className="lr-filters">
                <button
                  type="button"
                  aria-pressed={!someDepartments}
                  onClick={() => setSomeDepartments(false)}
                >
                  All employees
                </button>
                <button
                  type="button"
                  aria-pressed={someDepartments}
                  disabled={!departments.length}
                  onClick={() => setSomeDepartments(true)}
                >
                  Specific departments
                </button>
              </div>
              {someDepartments && (
                <div className="fm-choices">
                  {departments.map((department) => (
                    <label key={department.id}>
                      <input
                        type="checkbox"
                        checked={draft.departmentIds.includes(department.id)}
                        onChange={(event) =>
                          set({
                            departmentIds: event.target.checked
                              ? [...draft.departmentIds, department.id]
                              : draft.departmentIds.filter((id) => id !== department.id),
                          })
                        }
                      />
                      {department.name}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DetailCard>
        <DetailCard title="Questions">
          {locked && (
            <p className="lr-note mb-3">
              {form!.responses} {form!.responses === 1 ? "person has" : "people have"} answered. You
              can rename, reorder and add questions. To remove a question or change its type, close
              this form and duplicate it.
            </p>
          )}
          {draft.fields.map((field, index) => {
            const fieldLocked = locked && Boolean(field.id);
            return (
              <div
                className="lr-lesson-edit"
                data-open={open === index || undefined}
                key={field.id ?? `new-${index}`}
              >
                <header>
                  <span className="lr-num">{index + 1}</span>
                  <div className="lr-main">
                    <b>{field.label.trim() || "Untitled question"}</b>
                    <small>
                      {fieldTypeLabel[field.fieldType]} · {field.required ? "Required" : "Optional"}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="tl-outline lr-edit"
                    aria-expanded={open === index}
                    onClick={() => setOpen(open === index ? null : index)}
                  >
                    {open === index ? "Done" : "Edit"}
                  </button>
                  <button
                    type="button"
                    className="lr-icon"
                    aria-label="Move question up"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    className="lr-icon"
                    aria-label="Move question down"
                    disabled={index === draft.fields.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    className="lr-icon"
                    data-danger
                    aria-label="Delete question"
                    title={fieldLocked ? "People have answered this question" : undefined}
                    disabled={fieldLocked || draft.fields.length === 1}
                    onClick={() => {
                      set({ fields: draft.fields.filter((_, i) => i !== index) });
                      setOpen(
                        open === index ? null : open !== null && open > index ? open - 1 : open,
                      );
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </header>
                {open === index && (
                  <div className="fm-field-edit lr-form">
                    <label className="tl-field">
                      Question
                      <input
                        value={field.label}
                        maxLength={200}
                        onChange={(event) => setField(index, { label: event.target.value })}
                      />
                    </label>
                    <label className="tl-field">
                      Answer type
                      <select
                        value={field.fieldType}
                        disabled={fieldLocked}
                        onChange={(event) => {
                          const fieldType = event.target.value as DraftField["fieldType"];
                          setField(index, {
                            fieldType,
                            options:
                              choiceTypes.has(fieldType) && field.options.length < 2
                                ? ["Option 1", "Option 2"]
                                : field.options,
                          });
                        }}
                      >
                        {fieldTypes.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                      {fieldLocked && (
                        <small className="fm-help">
                          The type can’t change once people have answered.
                        </small>
                      )}
                    </label>
                    <label className="tl-field">
                      Help text (optional)
                      <input
                        value={field.help}
                        maxLength={200}
                        placeholder={
                          field.fieldType === "file" ? FILE_HINT : "Shown under the question"
                        }
                        onChange={(event) => setField(index, { help: event.target.value })}
                      />
                    </label>
                    {choiceTypes.has(field.fieldType) && (
                      <div className="tl-field">
                        Options
                        <div className="fm-options">
                          {field.options.map((option, o) => (
                            <div key={o}>
                              <input
                                aria-label={`Option ${o + 1}`}
                                value={option}
                                maxLength={100}
                                onChange={(event) =>
                                  setField(index, {
                                    options: field.options.map((value, j) =>
                                      j === o ? event.target.value : value,
                                    ),
                                  })
                                }
                              />
                              <button
                                type="button"
                                className="lr-icon"
                                aria-label={`Remove option ${o + 1}`}
                                disabled={field.options.length <= 2}
                                onClick={() =>
                                  setField(index, {
                                    options: field.options.filter((_, j) => j !== o),
                                  })
                                }
                              >
                                <X className="size-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                        {field.options.length < 20 && (
                          <button
                            type="button"
                            className="tl-link w-fit"
                            onClick={() =>
                              setField(index, {
                                options: [...field.options, `Option ${field.options.length + 1}`],
                              })
                            }
                          >
                            + Add option
                          </button>
                        )}
                      </div>
                    )}
                    <label className="lr-switch">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(event) => setField(index, { required: event.target.checked })}
                      />
                      Required
                    </label>
                  </div>
                )}
              </div>
            );
          })}
          {draft.fields.length < 40 && (
            <div className="tl-actions mt-3">
              <button
                type="button"
                className="tl-outline"
                onClick={() => {
                  set({ fields: [...draft.fields, blankField()] });
                  setOpen(draft.fields.length);
                }}
              >
                <Plus /> Add question
              </button>
            </div>
          )}
        </DetailCard>
      </fieldset>
      <fieldset className="tl-rail" disabled={action.busy}>
        <DetailCard title={status === "draft" ? "Before you publish" : "Form status"}>
          <ul className="lr-check">
            <li data-ok={hasName || undefined}>{hasName ? "✓" : "○"} Form name</li>
            <li data-ok={hasField || undefined}>{hasField ? "✓" : "○"} At least one question</li>
            <li data-ok={choicesOk || undefined}>
              {choicesOk ? "✓" : "○"} Choice questions have 2+ options
            </li>
          </ul>
          <p className="fm-status">
            <Chip status={status} label={statusLabel[status]} />
            {form?.responses
              ? `${form.responses} ${form.responses === 1 ? "response" : "responses"}`
              : ""}
          </p>
          {action.error && (
            <p className="tl-error mb-3" role="alert">
              {action.error}
            </p>
          )}
          <div className="tl-actions flex-wrap fm-actions">
            {status === "draft" ? (
              <>
                <button type="button" className="tl-outline" onClick={() => save(false)}>
                  <Check /> Save draft
                </button>
                <button
                  type="button"
                  className="tl-primary"
                  disabled={!hasName || !hasField}
                  onClick={() => save(true)}
                >
                  Publish
                </button>
              </>
            ) : (
              <>
                <button type="button" className="tl-primary" onClick={() => save(false)}>
                  <Check /> Save changes
                </button>
                {status === "closed" ? (
                  <button type="button" className="tl-outline" onClick={() => save(true)}>
                    Reopen
                  </button>
                ) : (
                  <button
                    type="button"
                    className="tl-outline"
                    onClick={() =>
                      action.run(
                        () => setFormStatus(form!.id, "closed"),
                        () => router.push(BASE),
                      )
                    }
                  >
                    Close form
                  </button>
                )}
              </>
            )}
            {form && (
              <button
                type="button"
                className="tl-outline"
                onClick={() =>
                  action.run(
                    () => duplicateForm(form.id),
                    (result) => result.id && router.push(`${BASE}?edit=${result.id}`),
                  )
                }
              >
                Duplicate
              </button>
            )}
          </div>
        </DetailCard>
        <DetailCard title="Employee preview">
          <div className="fm-preview lr-form" aria-hidden>
            <b>{draft.name.trim() || "Untitled form"}</b>
            {draft.fields.map((field, index) => (
              <PreviewField key={index} field={field} />
            ))}
          </div>
        </DetailCard>
      </fieldset>
    </FormsPage>
  );
}

function PreviewField({ field }: { field: DraftField }) {
  const label = (
    <span className="fm-label">
      {field.label.trim() || "Untitled question"} {!field.required && <small>(optional)</small>}
    </span>
  );
  const help = (field.help || (field.fieldType === "file" ? FILE_HINT : "")) && (
    <small className="fm-help">{field.help || FILE_HINT}</small>
  );
  let control;
  if (field.fieldType === "long") control = <textarea rows={2} disabled tabIndex={-1} />;
  else if (field.fieldType === "select")
    control = (
      <select disabled tabIndex={-1}>
        <option>Choose…</option>
      </select>
    );
  else if (field.fieldType === "multi")
    control = (
      <div className="fm-choices">
        {field.options.map((option, i) => (
          <label key={i}>
            <input type="checkbox" disabled tabIndex={-1} /> {option}
          </label>
        ))}
      </div>
    );
  else if (field.fieldType === "boolean")
    control = (
      <label className="lr-switch">
        <input type="checkbox" disabled tabIndex={-1} /> Yes
      </label>
    );
  else if (field.fieldType === "file")
    control = (
      <span className="tl-outline w-fit" aria-hidden>
        Choose file
      </span>
    );
  else
    control = (
      <input
        disabled
        tabIndex={-1}
        type={
          field.fieldType === "date" ? "date" : field.fieldType === "number" ? "number" : "text"
        }
      />
    );
  return (
    <div className="tl-field">
      {label}
      {control}
      {help}
    </div>
  );
}

const responseStatuses: ("All" | SubmissionStatus)[] = [
  "All",
  "Pending",
  "Approved",
  "Rejected",
  "Saved",
  "Withdrawn",
];

function csvCell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function Responses({ data }: { data: HrFormsData }) {
  const router = useRouter();
  const [status, setStatus] = useState<(typeof responseStatuses)[number]>("All");
  const [department, setDepartment] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const answered = data.forms.filter((form) => form.responses > 0);
  const form = data.forms.find((item) => item.id === data.responseFormId) ?? null;

  if (!form) {
    return (
      <div className="tl-wide">
        <DetailCard title="Responses">
          <p className="tl-empty">
            No responses yet. They appear here once employees submit a form.
          </p>
        </DetailCard>
      </div>
    );
  }

  const departmentNames = [
    ...new Set(data.responses.map((item) => item.department).filter(Boolean)),
  ] as string[];
  const present = responseStatuses.filter(
    (item) => item === "All" || data.responses.some((response) => response.status === item),
  );
  const visible = data.responses.filter(
    (item) =>
      (status === "All" || item.status === status) &&
      (!department || item.department === department),
  );
  const open: Response | null = data.responses.find((item) => item.id === openId) ?? null;
  const preview = form.fields.find((field) => field.fieldType !== "file");
  const counts = present.filter((item) => item !== "All");

  function exportCsv() {
    const header = [
      "Employee",
      "Department",
      "Submitted",
      "Status",
      ...form!.fields.map((f) => f.label),
    ];
    const rows = visible.map((item) => [
      item.employee,
      item.department ?? "",
      item.submittedAt.slice(0, 10),
      item.status,
      ...form!.fields.map((field) => {
        const text = answerText(field, item.values[field.key]);
        return text === "—" ? "" : text;
      }),
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${form!.name.replace(/[^\w-]+/g, "-").toLowerCase()}-responses.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="tl-rail">
        <DetailCard title="Responses">
          <div className="fm-toolbar lr-form">
            <label className="tl-field">
              Form
              <select
                value={form.id}
                onChange={(event) =>
                  router.push(`${BASE}?tab=responses&form=${event.target.value}`)
                }
              >
                {answered.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.responses})
                  </option>
                ))}
              </select>
            </label>
            <label className="tl-field">
              Department
              <select value={department} onChange={(event) => setDepartment(event.target.value)}>
                <option value="">All departments</option>
                {departmentNames.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          </div>
          {present.length > 2 && (
            <div className="lr-filters">
              {present.map((item) => (
                <button key={item} aria-pressed={item === status} onClick={() => setStatus(item)}>
                  {item}
                </button>
              ))}
            </div>
          )}
          {visible.length ? (
            visible.map((item) => (
              <div className="lr-row" key={item.id}>
                <div className="lr-person">
                  <span className="lr-avatar" aria-hidden>
                    {initials(item.employee)}
                  </span>
                  <div className="lr-main">
                    <b>{item.employee}</b>
                    <small>
                      {[
                        item.department,
                        formDate(item.submittedAt),
                        preview && item.values[preview.key] !== undefined
                          ? answerText(preview, item.values[preview.key]).slice(0, 60)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                </div>
                <Chip status={item.status} />
                <button className="tl-outline" onClick={() => setOpenId(item.id)}>
                  View
                </button>
              </div>
            ))
          ) : (
            <p className="tl-empty">No responses match.</p>
          )}
          <div className="tl-actions mt-3">
            <button
              type="button"
              className="tl-outline"
              disabled={!visible.length}
              onClick={exportCsv}
            >
              Export CSV
            </button>
          </div>
        </DetailCard>
      </div>
      <div className="tl-rail">
        <DetailCard title={form.name} highlight>
          <div className="lr-counts">
            {counts.slice(0, 3).map((item) => (
              <div key={item}>
                <strong>
                  {data.responses.filter((response) => response.status === item).length}
                </strong>
                {item}
              </div>
            ))}
          </div>
        </DetailCard>
        <Tip title="Attachments are private">
          Files open through a short-lived link for HR, approvers and the employee who sent them.
        </Tip>
      </div>
      {open && (
        <TimeDialog title={form.name} close={() => setOpenId(null)}>
          <div className="lr-reader">
            <div className="lr-split">
              <div className="lr-person">
                <span className="lr-avatar" aria-hidden>
                  {initials(open.employee)}
                </span>
                <div className="lr-main">
                  <b>{open.employee}</b>
                  <small>
                    {[open.department, formDate(open.submittedAt)].filter(Boolean).join(" · ")}
                  </small>
                </div>
              </div>
              <Chip status={open.status} />
            </div>
            <AnswerList fields={form.fields} values={open.values} />
            <div className="tl-actions">
              <button type="button" className="tl-outline" onClick={() => setOpenId(null)}>
                Close
              </button>
            </div>
          </div>
        </TimeDialog>
      )}
    </>
  );
}
