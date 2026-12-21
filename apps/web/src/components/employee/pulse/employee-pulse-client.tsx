"use client";

import { useRouter } from "next/navigation";

import { submitEmployeePulseAction } from "@/app/(employee)/employee/pulse/actions";
import { SurveyAnswerForm } from "@/components/pulse/survey-answer-form";

import { useState } from "react";
import { CheckCircle, ChevronRight, FileCheck2, ShieldCheck, workplaceDate } from "../workplace";
import type { PulseRunSection } from "@/lib/hr/pulse-survey-runs";

type OpenSurvey = {
  id: string;
  name: string;
  opensOn: string;
  closesOn: string;
  alreadyAnswered: boolean;
  sections: PulseRunSection[];
};

export function EmployeePulseClient({ surveys }: { surveys: OpenSurvey[] }) {
  const router = useRouter();

  const [completed, setCompleted] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const answered = (s: OpenSurvey) => s.alreadyAnswered || completed.includes(s.id);
  const current =
    surveys.find((s) => s.id === selected) ?? surveys.find((s) => !answered(s)) ?? surveys[0];
  if (!current)
    return (
      <p className="tl-card tl-wide tl-empty">
        No open surveys. New surveys from HR will appear here.
      </p>
    );
  return (
    <>
      <div className="min-w-0 scroll-mt-24" id="pulse-response">
        {surveys.map((survey) => (
          <div key={survey.id} hidden={current !== survey}>
            {answered(survey) ? (
              <section role="status" className="tl-card wp-progress wp-focus">
                <CheckCircle />
                <h2>Thank you</h2>
                <p>
                  You’ve answered {survey.name}. This survey closes {workplaceDate(survey.closesOn)}
                  .
                </p>
              </section>
            ) : (
              <SurveyAnswerForm
                employeeReview
                description={"Closes " + workplaceDate(survey.closesOn)}
                title={survey.name}
                sections={survey.sections}
                onSubmit={async (answers) => {
                  const result = await submitEmployeePulseAction({ runId: survey.id, answers });
                  if (!result.ok) throw new Error(result.error);
                  setCompleted((prev) => [...prev, survey.id]);
                  setSelected(survey.id);
                  router.refresh();
                }}
              />
            )}
          </div>
        ))}
      </div>
      <div className="tl-rail">
        <section className="tl-card wp-progress">
          <div className="tl-head">
            <h2>How responses work</h2>
            <span className="wp-icon">
              <ShieldCheck />
            </span>
          </div>
          <p>Your name is not shown alongside the survey average.</p>
          <small>You can respond once per survey. Check your answers before submitting.</small>
        </section>
        <section className="tl-card">
          <h2>Open surveys</h2>
          {surveys.map((s) => (
            <button
              key={s.id}
              className="wp-task"
              aria-pressed={current === s}
              onClick={() => {
                setSelected(s.id);
                document.getElementById("pulse-response")?.scrollIntoView({ block: "start" });
              }}
            >
              <span className="wp-icon">{answered(s) ? <CheckCircle /> : <FileCheck2 />}</span>
              <span className="flex-1">
                <b>{s.name}</b>
                <small>Closes {workplaceDate(s.closesOn)}</small>
              </span>
              <span className={answered(s) ? "tl-status good" : "tl-status waiting"}>
                {answered(s) ? "Answered" : "To do"}
              </span>
              <ChevronRight />
            </button>
          ))}
        </section>
      </div>
    </>
  );
}
