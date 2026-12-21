"use client";

import { useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TimeDialog } from "@/components/employee/time-leave";
import type { PulseRunSection } from "@/lib/hr/pulse-survey-runs";

export type SurveyAnswerPayload = {
  questionId: string;
  score?: number | null;
  textValue?: string | null;
  booleanValue?: boolean | null;
  choiceIds: string[];
};

export function SurveyAnswerForm({
  title,
  description,
  sections,
  onSubmit,
  submitLabel = "Submit answers",
  employeeReview = false,
}: {
  title: string;
  description?: string;
  sections: PulseRunSection[];
  onSubmit: (answers: SurveyAnswerPayload[]) => Promise<void>;
  submitLabel?: string;
  employeeReview?: boolean;
}) {
  const questions = useMemo(() => sections.flatMap((section) => section.questions), [sections]);
  const [answers, setAnswers] = useState<Record<string, SurveyAnswerPayload>>(() => {
    const initial: Record<string, SurveyAnswerPayload> = {};
    for (const question of questions) {
      initial[question.id] = { questionId: question.id, choiceIds: [] };
    }
    return initial;
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [review, setReview] = useState(false);
  const summary = employeeReview
    ? questions.map((q) => {
        const a = answers[q.id];
        const value =
          a?.score != null
            ? String(a.score)
            : a?.booleanValue != null
              ? a.booleanValue
                ? "Yes"
                : "No"
              : a?.textValue?.trim() ||
                q.choices
                  .filter((c) => a?.choiceIds.includes(c.id))
                  .map((c) => c.label)
                  .join(", ");
        return { ...q, value };
      })
    : [];
  const required = summary.filter((q) => q.required);
  const tracked = required.length ? required : summary;
  const count = tracked.filter((q) => q.value).length;

  const setAnswer = (questionId: string, updates: Partial<SurveyAnswerPayload>) => {
    setAnswers((prev) => {
      const current = prev[questionId] ?? { questionId, choiceIds: [] };
      const next: SurveyAnswerPayload = {
        ...current,
        ...updates,
        questionId,
        choiceIds: updates.choiceIds ?? current.choiceIds,
      };
      return { ...prev, [questionId]: next };
    });
  };

  const submit = () => {
    setReview(false);
    setErrorMsg(null);
    startTransition(async () => {
      try {
        await onSubmit(Object.values(answers));
      } catch (error) {
        setErrorMsg(error instanceof Error ? error.message : "Could not submit.");
      }
    });
  };

  return (
    <form
      className={employeeReview ? "tl-card tl-form wp-survey" : "space-y-6"}
      onSubmit={(event) => {
        event.preventDefault();
        if (isPending) return;
        if (employeeReview) setReview(true);
        else submit();
      }}
    >
      <Card className={employeeReview ? "gap-0 border-0 bg-transparent py-0 shadow-none" : "py-0"}>
        {employeeReview ? (
          <div className="grid gap-3">
            <div className="tl-head">
              <h2>{title}</h2>
              <span className="tl-status good">Open</span>
            </div>
            <div className="tl-head flex-wrap">
              <small>{description}</small>
              <small aria-live="polite">
                {count} of {tracked.length} {required.length ? "required " : ""}answered
              </small>
            </div>
            <span className="wp-meter">
              <span style={{ width: `${(100 * count) / (tracked.length || 1)}%` }} />
            </span>
          </div>
        ) : (
          <CardHeader className="border-b px-5 py-4">
            <CardTitle>{title}</CardTitle>
            {description ? <CardDescription>{description}</CardDescription> : null}
          </CardHeader>
        )}
        <CardContent className={employeeReview ? "space-y-5 px-0 pt-4" : "space-y-6 px-5 py-5"}>
          <fieldset disabled={isPending} className="min-w-0 space-y-6">
            {sections.map((section) => (
              <section className="space-y-4" key={section.id}>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">{section.title}</h3>
                  {section.description ? (
                    <p className="text-xs text-muted-foreground">{section.description}</p>
                  ) : null}
                </div>
                {section.questions.map((question) => {
                  const answer = answers[question.id];
                  return (
                    <div
                      className={
                        employeeReview
                          ? "space-y-3 border-t pt-4"
                          : "space-y-2 rounded-xl border p-4"
                      }
                      key={question.id}
                    >
                      <p className="text-sm font-medium text-foreground">
                        {question.title}
                        {question.required ? (
                          <span className="ml-1 text-destructive">*</span>
                        ) : null}
                        {employeeReview && !question.required && <small> (optional)</small>}
                      </p>
                      {question.description ? (
                        <p className="text-xs text-muted-foreground">{question.description}</p>
                      ) : null}

                      {question.questionType === "rating" || question.questionType === "enps" ? (
                        <div
                          className="flex flex-wrap gap-2"
                          role="group"
                          aria-label={question.title}
                        >
                          {Array.from(
                            {
                              length:
                                (question.questionType === "enps"
                                  ? 10
                                  : (question.ratingScale?.max ?? 5)) -
                                (question.questionType === "enps"
                                  ? 0
                                  : (question.ratingScale?.min ?? 1)) +
                                1,
                            },
                            (_, index) => {
                              const min =
                                question.questionType === "enps"
                                  ? 0
                                  : (question.ratingScale?.min ?? 1);
                              const value = min + index;
                              const selected = answer?.score === value;
                              return (
                                <button
                                  className={`flex h-9 min-w-9 items-center justify-center rounded-md border px-2 text-sm font-medium ${
                                    selected
                                      ? "border-[var(--accent-primary)] bg-[var(--surface-accent-soft)] text-[var(--accent-primary)]"
                                      : "border-border bg-card text-foreground hover:border-[var(--accent-primary)]"
                                  }`}
                                  key={value}
                                  aria-pressed={selected}
                                  title={question.ratingScale?.labels?.[String(value)]}
                                  onClick={() => setAnswer(question.id, { score: value })}
                                  type="button"
                                >
                                  {value}
                                </button>
                              );
                            },
                          )}
                        </div>
                      ) : null}

                      {employeeReview && question.ratingScale?.labels && (
                        <div className="tl-head">
                          <small>
                            {question.ratingScale.labels[String(question.ratingScale.min)]}
                          </small>
                          <small>
                            {question.ratingScale.labels[String(question.ratingScale.max)]}
                          </small>
                        </div>
                      )}
                      {question.questionType === "yes_no" ? (
                        <div className="flex gap-2">
                          {([true, false] as const).map((value) => (
                            <button
                              className={`rounded-md border px-3 py-1.5 text-sm ${
                                answer?.booleanValue === value
                                  ? "border-[var(--accent-primary)] bg-[var(--surface-accent-soft)]"
                                  : "border-border"
                              }`}
                              key={String(value)}
                              aria-pressed={answer?.booleanValue === value}
                              onClick={() => setAnswer(question.id, { booleanValue: value })}
                              type="button"
                            >
                              {value ? "Yes" : "No"}
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {question.questionType === "single_choice" ? (
                        <div className="space-y-2">
                          {question.choices.map((choice) => (
                            <label className="flex items-center gap-2 text-sm" key={choice.id}>
                              <input
                                checked={answer?.choiceIds[0] === choice.id}
                                className="size-4 accent-primary"
                                name={`q-${question.id}`}
                                onChange={() => setAnswer(question.id, { choiceIds: [choice.id] })}
                                type="radio"
                              />
                              {choice.label}
                            </label>
                          ))}
                        </div>
                      ) : null}

                      {question.questionType === "multi_choice" ? (
                        <div className="space-y-2">
                          {question.choices.map((choice) => {
                            const checked = answer?.choiceIds.includes(choice.id) ?? false;
                            return (
                              <label className="flex items-center gap-2 text-sm" key={choice.id}>
                                <input
                                  checked={checked}
                                  className="size-4 accent-primary"
                                  onChange={() => {
                                    const current = answer?.choiceIds ?? [];
                                    setAnswer(question.id, {
                                      choiceIds: checked
                                        ? current.filter((id) => id !== choice.id)
                                        : [...current, choice.id],
                                    });
                                  }}
                                  type="checkbox"
                                />
                                {choice.label}
                              </label>
                            );
                          })}
                        </div>
                      ) : null}

                      {question.questionType === "short_text" ? (
                        <Input
                          aria-label={question.title}
                          onChange={(event) =>
                            setAnswer(question.id, { textValue: event.target.value })
                          }
                          value={answer?.textValue ?? ""}
                        />
                      ) : null}

                      {question.questionType === "long_text" ? (
                        <textarea
                          aria-label={question.title}
                          className="min-h-24 w-full rounded-lg border border-input bg-[var(--surface-card)] px-3 py-2 text-sm"
                          onChange={(event) =>
                            setAnswer(question.id, { textValue: event.target.value })
                          }
                          value={answer?.textValue ?? ""}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </section>
            ))}
          </fieldset>
        </CardContent>
      </Card>
      {errorMsg ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMsg}
        </p>
      ) : null}
      {employeeReview ? (
        <div className="tl-submit">
          <button
            className="tl-primary"
            type="submit"
            disabled={isPending || !count || required.some((q) => !q.value)}
          >
            {isPending ? "Submitting…" : "Review answers →"}
          </button>
        </div>
      ) : (
        <Button disabled={isPending} type="submit">
          {isPending ? "Submitting…" : submitLabel}
        </Button>
      )}
      {review && (
        <TimeDialog title="Review answers" close={() => setReview(false)}>
          {summary.map((q) => (
            <div key={q.id}>
              <small>{q.title}</small>
              <p className="whitespace-pre-wrap">{q.value || "Not answered"}</p>
            </div>
          ))}
          <p>You can only respond once.</p>
          <div className="tl-actions">
            <button className="tl-outline" type="button" onClick={() => setReview(false)}>
              Edit
            </button>
            <button className="tl-primary" type="button" disabled={isPending} onClick={submit}>
              Submit response
            </button>
          </div>
        </TimeDialog>
      )}
    </form>
  );
}
