"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Paperclip } from "@/components/portal/product-icons";
import {
  answerText,
  isFileAnswer,
  type Answer,
  type ApprovalMode,
  type Field,
  type FormResult,
} from "@/lib/forms/types";
import "./forms.css";

export {
  Chip,
  initials,
  LearningPage as FormsPage,
  learningDate as formDate,
  Tip,
} from "../learning/shared";

export function ModeTag({ mode }: { mode: ApprovalMode }) {
  return (
    <span className="lr-tag fm-mode" data-approval={mode === "approval" || undefined}>
      {mode === "approval" ? "Needs approval" : "Record only"}
    </span>
  );
}

export function AnswerList({
  fields,
  values,
}: {
  fields: Field[];
  values: Record<string, Answer>;
}) {
  const shown = fields.filter(
    (field) => values[field.key] !== undefined && values[field.key] !== "",
  );
  if (!shown.length) return <p className="tl-empty">No answers.</p>;
  return (
    <dl className="fm-answers">
      {shown.map((field) => {
        const value = values[field.key];
        return (
          <div key={field.key}>
            <dt>{field.label}</dt>
            <dd>
              {isFileAnswer(value) ? (
                <a
                  href={`/api/files/${value.fileId}/download`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Paperclip className="size-4" /> {value.name}
                </a>
              ) : (
                answerText(field, value)
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Runs a forms server action and refreshes server data after a successful write. */
export function useFormAction() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function run(action: () => Promise<FormResult>, then?: (result: FormResult) => void) {
    setError("");
    setNotice("");
    start(async () => {
      try {
        const result = await action();
        if (result.error) return setError(result.error);
        if (result.success) setNotice(result.success);
        then?.(result);
        router.refresh();
      } catch {
        setError("Could not save this change. Please try again.");
      }
    });
  }

  return { busy, error, notice, run, setError, setNotice };
}
