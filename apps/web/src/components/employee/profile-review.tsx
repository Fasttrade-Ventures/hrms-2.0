"use client";
import { useState, useTransition, type ReactNode } from "react";
import { TimeDialog } from "./time-leave";
import { ArrowRight } from "./workplace";
import { Fact } from "./detail";

export function VisibilityIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg
      aria-hidden
      width="18"
      height="18"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.7"
      fill="none"
      strokeLinecap="round"
    >
      <path d="M2 12Q12-4 22 12Q12 28 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {!hidden && <path d="M3 3l18 18" />}
    </svg>
  );
}

export function PrivateId({ value }: { value?: string | null }) {
  const [hidden, setHidden] = useState(true);
  if (!value) return <>—</>;
  return (
    <span className="inline-flex items-center gap-2">
      {hidden ? `••••••${value.length > 4 ? value.slice(-4) : ""}` : value}
      <button
        type="button"
        className="tl-link p-1"
        onClick={() => setHidden(!hidden)}
        aria-label={`${hidden ? "Show" : "Hide"} ID number`}
      >
        <VisibilityIcon hidden={hidden} />
      </button>
    </span>
  );
}

type Result = { success?: string; error?: string };
export type ProfileField = {
  name: string;
  label: string;
  initial: string;
  wide?: boolean;
  autoComplete?: string;
  maxLength?: number;
  max?: number;
  options?: string[];
};

export function ProfileReview({
  fields,
  save,
  title,
  preview,
}: {
  fields: ProfileField[];
  save: (state: Result, data: FormData) => Promise<Result>;
  title: string;
  preview: (values: Record<string, string>) => ReactNode;
}) {
  const [saved, setSaved] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.initial])),
  );
  const [values, setValues] = useState(saved);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  const changed = fields.filter((f) =>
    f.max != null
      ? Number(values[f.name]) !== Number(saved[f.name])
      : values[f.name]?.trim() !== saved[f.name],
  );
  const close = () => {
    setOpen(false);
    setResult({});
  };
  function confirm() {
    if (pending) return;
    const data = new FormData();
    const next = { ...values };
    for (const field of fields) {
      const value = values[field.name]?.trim() ?? field.initial;
      next[field.name] = value;
      data.set(field.name, value);
    }
    start(async () => {
      const outcome = await save({}, data);
      setResult(outcome);
      if (!outcome.error) {
        setSaved(next);
        setValues(next);
        setOpen(false);
      }
    });
  }
  return (
    <>
      <form
        className="tl-card"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed.length) setOpen(true);
        }}
      >
        <h2>{title}</h2>
        <div className="ed-fields">
          {fields.map((field) => {
            const { name, options, max } = field;
            const attrs = {
              id: name,
              name,
              autoComplete: field.autoComplete,
              value: values[name],
              disabled: pending,
              onChange: (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
                setResult({});
                setValues({ ...values, [name]: e.target.value });
              },
            };
            return (
              <label key={name} className={`tl-field ${field.wide ? "tl-wide" : ""}`}>
                {field.label}
                {options ? (
                  <select {...attrs}>
                    <option value="">Select state</option>
                    {options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                ) : max != null ? (
                  <input {...attrs} type="number" min={0} max={max} step="0.01" required />
                ) : (
                  <input
                    {...attrs}
                    maxLength={field.maxLength}
                    type={name === "phone" ? "tel" : "text"}
                  />
                )}
              </label>
            );
          })}
        </div>
        {result.success && (
          <p className="mt-4 tl-calc" role="status">
            {result.success}
          </p>
        )}
        <div className="tl-actions ed-buttons">
          <button type="submit" className="tl-primary" disabled={pending || !changed.length}>
            Review changes <ArrowRight />
          </button>
        </div>
      </form>
      <div className="tl-rail">{preview(values)}</div>
      {open && (
        <TimeDialog title="Review changes" close={close} busy={pending}>
          <div>
            {changed.map(({ name, label }) => (
              <Fact key={name} label={label}>
                <small>{saved[name] || "Not set"} → </small>
                {values[name]?.trim() || "Remove"}
              </Fact>
            ))}
          </div>
          {result.error && (
            <p className="tl-error" role="alert">
              {result.error}
            </p>
          )}
          <div className="tl-actions ed-buttons">
            <button className="tl-outline" disabled={pending} onClick={close}>
              Edit
            </button>
            <button className="tl-primary" disabled={pending} onClick={confirm}>
              {pending ? "Saving…" : "Save changes"}
            </button>
          </div>
        </TimeDialog>
      )}
    </>
  );
}
