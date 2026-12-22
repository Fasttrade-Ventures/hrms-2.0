"use client";

import { useState } from "react";
import { DetailCard } from "@/components/employee/detail";
import { TimeDialog } from "@/components/employee/time-leave";
import { Bell } from "@/components/portal/product-icons";
import { learningStatus, type ManagerLearningData, type TeamRow } from "@/lib/learning/types";
import {
  Chip,
  initials,
  LearningPage,
  learningDate,
  Meter,
  Tip,
  useLearningAction,
} from "./shared";

const filters = ["Everyone", "Overdue", "Not started"] as const;

export function ManagerLearning({ data }: { data: ManagerLearningData }) {
  const { busy, error, notice, run, setError } = useLearningAction();
  const [filter, setFilter] = useState<(typeof filters)[number]>("Everyone");
  const [target, setTarget] = useState<TeamRow | null>(null);
  const rows = data.team.map((row) => ({
    row,
    status: learningStatus(row.completedCount, row.lessonCount, row.dueOn, data.today),
  }));
  const visible = rows.filter(({ status }) => filter === "Everyone" || status === filter);
  const count = (status: string) => rows.filter((item) => item.status === status).length;

  return (
    <LearningPage
      title="Team Learning"
      subtitle="Track course progress for your direct reports."
      tabs={[["Team learning", "/manager/team-learning"]]}
      current="Team learning"
      notice={notice}
    >
      {error && !target && (
        <p className="tl-wide tl-error" role="alert">
          {error}
        </p>
      )}
      <div className="tl-rail">
        <DetailCard title="Team courses">
          <div className="lr-filters">
            {filters.map((item) => (
              <button key={item} aria-pressed={item === filter} onClick={() => setFilter(item)}>
                {item}
              </button>
            ))}
          </div>
          {visible.map(({ row, status }) => {
            const remindable =
              row.canRemind && status !== "Complete" && row.remindedOn !== data.today;
            return (
              <div className="lr-row" key={`${row.employeeId}:${row.courseId}`}>
                <div className="lr-person">
                  <span className="lr-avatar" aria-hidden>
                    {initials(row.name)}
                  </span>
                  <div className="lr-main">
                    <b>{row.name}</b>
                    <small>
                      {row.title} · {row.completedCount} of {row.lessonCount} lessons
                      {row.dueOn && ` · Due ${learningDate(row.dueOn)}`}
                      {row.remindedOn === data.today && " · Reminded today"}
                    </small>
                    <Meter done={row.completedCount} total={row.lessonCount} />
                  </div>
                </div>
                <Chip status={status} />
                {remindable && (
                  <button
                    className="tl-outline"
                    onClick={() => {
                      setError("");
                      setTarget(row);
                    }}
                  >
                    Remind
                  </button>
                )}
              </div>
            );
          })}
          {!visible.length && (
            <p className="tl-empty">
              {!data.members
                ? "You have no direct reports."
                : !rows.length
                  ? "Your team has no courses yet."
                  : filter === "Overdue"
                    ? "No overdue courses."
                    : "Everyone has started their courses."}
            </p>
          )}
        </DetailCard>
      </div>
      <div className="tl-rail">
        <DetailCard title="Team progress" highlight>
          <div className="lr-counts">
            <div>
              <strong>{count("Overdue")}</strong>Overdue
            </div>
            <div>
              <strong>{count("In progress") + count("Not started")}</strong>To do
            </div>
            <div>
              <strong>{count("Complete")}</strong>Complete
            </div>
          </div>
        </DetailCard>
        <Tip title="Quiz answers stay private">
          You see progress and due dates for your direct reports. Their knowledge check answers are
          never shared.
        </Tip>
      </div>
      {target && (
        <TimeDialog title="Send reminder" busy={busy} close={() => setTarget(null)}>
          <p>
            Remind {target.name} about <b>{target.title}</b>? They’ll get an in-app notification.
          </p>
          {error && (
            <p className="tl-error" role="alert">
              {error}
            </p>
          )}
          <div className="tl-actions">
            <button className="tl-outline" disabled={busy} onClick={() => setTarget(null)}>
              Cancel
            </button>
            <button
              className="tl-primary"
              disabled={busy}
              onClick={() =>
                run(
                  { type: "remind", employeeId: target.employeeId, courseId: target.courseId },
                  () => setTarget(null),
                )
              }
            >
              <Bell /> Send reminder
            </button>
          </div>
        </TimeDialog>
      )}
    </LearningPage>
  );
}
