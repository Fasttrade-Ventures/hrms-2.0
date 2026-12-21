"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { completeLessonAction } from "@/app/(employee)/employee/learning/actions";
import type { EmployeeCourse } from "@/lib/learning/service";
import { ArrowRight, BookOpen, CheckCircle, ChevronRight, GraduationCap } from "./workplace";
import { HistoryFilter, TimeDialog } from "./time-leave";

function Meter({ percent }: { percent: number }) {
  return (
    <span className="wp-meter">
      <span style={{ width: `${percent}%` }} />
    </span>
  );
}
function MarkDone() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="tl-primary">
      {pending ? "Saving…" : "Mark done"}
    </button>
  );
}
function status(c: EmployeeCourse) {
  if (!c.lessons.length) return "No lessons";
  if (c.progress?.complete) return "Complete";
  return c.lessons.some((l) => l.completed) ? "In progress" : "Not started";
}
export function EmployeeLearning({
  courses,
  error,
}: {
  courses: EmployeeCourse[];
  error?: string;
}) {
  const [filter, setFilter] = useState("");
  const [selection, setSelection] = useState<{ course: string; lesson?: string } | null>(null);
  const current = courses.find((c) => c.id === selection?.course);
  const lesson = current?.lessons.find((l) => l.id === selection?.lesson);
  const focus =
    courses.find((c) => status(c) === "In progress") ??
    courses.find((c) => status(c) === "Not started");
  const next = focus?.lessons.find((l) => !l.completed);
  const lessons = courses.flatMap((c) => c.lessons);
  const done = lessons.filter((l) => l.completed).length;
  const visible = courses.filter((c) => !filter || status(c) === filter);
  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div>
          <h1>Learning</h1>
          <p>Continue your lessons and track course progress.</p>
        </div>
      </div>
      {error && (
        <p role="alert" className="tl-error tl-wide">
          {error}
        </p>
      )}
      {!courses.length ? (
        <p className="tl-card tl-empty tl-wide">
          No courses yet. Your lessons will appear here when HR enrols you.
        </p>
      ) : (
        <>
          <section className="tl-card wp-progress wp-focus">
            {focus && next ? (
              <>
                <div className="tl-row flex-wrap">
                  <span className="tl-status good">{status(focus)}</span>
                  <small>{focus.title}</small>
                </div>
                <h2>{next.title}</h2>
                <small>
                  Lesson {focus.lessons.indexOf(next) + 1} of {focus.lessons.length}
                </small>
                <Meter percent={focus.progress?.percent ?? 0} />
                <button
                  className="tl-primary"
                  onClick={() => setSelection({ course: focus.id, lesson: next.id })}
                >
                  {status(focus) === "In progress" ? "Continue" : "Start"} lesson <ArrowRight />
                </button>
              </>
            ) : (
              <>
                <h2>{lessons.length ? "All available lessons complete" : "No lessons yet"}</h2>
                <p>
                  {lessons.length
                    ? "Revisit a lesson from My courses."
                    : "Lessons will appear when HR publishes them."}
                </p>
              </>
            )}
          </section>
          <section className="tl-card wp-summary">
            <div className="tl-head">
              <h2>Your progress</h2>
              <span className="wp-icon">
                <GraduationCap />
              </span>
            </div>
            <p>
              <strong>
                {courses.filter((c) => c.progress?.complete).length} of {courses.length}
              </strong>{" "}
              courses complete
            </p>
            <Meter percent={(done * 100) / (lessons.length || 1)} />
            <div className="tl-head">
              <small>Lessons completed</small>
              <b>
                {done} of {lessons.length}
              </b>
            </div>
          </section>
          <section className="tl-card tl-wide tl-history">
            <div className="tl-head flex-wrap">
              <h2>My courses</h2>
              <HistoryFilter value={filter} values={courses.map(status)} onChange={setFilter} />
            </div>
            {visible.map((c) => (
              <button
                key={c.id}
                className="wp-task wp-course"
                onClick={() => setSelection({ course: c.id })}
              >
                <span className="wp-icon">
                  <BookOpen />
                </span>
                <span className="min-w-0 flex-1">
                  <b>{c.title}</b>
                  <small>
                    {c.lessons.filter((l) => l.completed).length} of {c.lessons.length} lessons
                  </small>
                  {c.progress && <Meter percent={c.progress.percent} />}
                </span>
                {c.progress && <small className="tl-desktop">{c.progress.percent}%</small>}
                <span
                  className={`tl-status ${status(c) === "In progress" || c.progress?.complete ? "good" : ""}`}
                >
                  {status(c)}
                </span>
                <ChevronRight />
              </button>
            ))}
            {!visible.length && <p className="tl-empty">No courses match this status.</p>}
          </section>
        </>
      )}
      {current && (
        <TimeDialog
          key={lesson?.id ?? current.id}
          title={lesson?.title ?? current.title}
          close={() => setSelection(null)}
        >
          {lesson ? (
            <>
              <small>
                {current.title} · Lesson {current.lessons.indexOf(lesson) + 1} of{" "}
                {current.lessons.length}
              </small>
              <p className="whitespace-pre-wrap leading-relaxed">{lesson.body}</p>
              <div className="tl-actions">
                <button className="tl-outline" onClick={() => setSelection({ course: current.id })}>
                  All lessons
                </button>
                {lesson.completed ? (
                  <span className="tl-status good">Done</span>
                ) : (
                  <form action={completeLessonAction}>
                    <input type="hidden" name="lessonId" value={lesson.id} />
                    <MarkDone />
                  </form>
                )}
              </div>
            </>
          ) : (
            <div>
              {!current.lessons.length && <p>No lessons yet.</p>}
              {current.lessons.map((l, i) => (
                <button
                  className="wp-task"
                  key={l.id}
                  onClick={() => setSelection({ course: current.id, lesson: l.id })}
                >
                  <span className="wp-icon">{l.completed ? <CheckCircle /> : <BookOpen />}</span>
                  <span>
                    <b>
                      {i + 1}. {l.title}
                    </b>
                    <small>{l.completed ? "Done" : "Open lesson"}</small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </div>
          )}
        </TimeDialog>
      )}
    </div>
  );
}
