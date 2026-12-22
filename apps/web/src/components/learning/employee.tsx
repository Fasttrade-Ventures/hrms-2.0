"use client";

import Link from "next/link";
import { useState } from "react";
import { DetailCard } from "@/components/employee/detail";
import { TimeDialog } from "@/components/employee/time-leave";
import { ArrowRight, ExternalLink } from "@/components/employee/workplace";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
} from "@/components/portal/product-icons";
import {
  categories,
  learningStatus,
  type EmployeeCourse,
  type EmployeeLearningData,
} from "@/lib/learning/types";
import {
  Chip,
  LearningPage,
  learningDate,
  MandatoryTag,
  Meter,
  Tip,
  useLearningAction,
} from "./shared";

const BASE = "/employee/learning";
const tabs: [string, string][] = [
  ["My learning", BASE],
  ["Catalogue", `${BASE}?tab=catalogue`],
];

const doneCount = (course: EmployeeCourse) =>
  course.lessons.filter((lesson) => lesson.completed).length;
const statusOf = (course: EmployeeCourse, today: string) =>
  learningStatus(doneCount(course), course.lessons.length, course.dueOn, today);
const facts = (course: EmployeeCourse) =>
  [
    course.category,
    course.duration,
    `${course.lessons.length} ${course.lessons.length === 1 ? "lesson" : "lessons"}`,
    course.dueOn && `Due ${learningDate(course.dueOn)}`,
  ]
    .filter(Boolean)
    .join(" · ");

export function EmployeeLearning({
  data,
  tab,
  courseId,
  lessonId,
}: {
  data: EmployeeLearningData;
  tab: "mine" | "catalogue";
  courseId?: string;
  lessonId?: string;
}) {
  const action = useLearningAction();
  const course = data.courses.find((item) => item.id === courseId);
  return (
    <LearningPage
      title="Learning"
      subtitle="Continue your lessons and track course progress."
      tabs={tabs}
      current={tab === "catalogue" && !course ? "Catalogue" : "My learning"}
      notice={action.notice}
    >
      {action.error && (
        <p className="tl-wide tl-error" role="alert">
          {action.error}
        </p>
      )}
      {course ? (
        <CourseDetail course={course} today={data.today} initialLesson={lessonId} action={action} />
      ) : tab === "catalogue" ? (
        <Catalogue data={data} action={action} />
      ) : (
        <MyLearning data={data} />
      )}
    </LearningPage>
  );
}

function MyLearning({ data }: { data: EmployeeLearningData }) {
  const rank = (course: EmployeeCourse) =>
    `${statusOf(course, data.today) === "Overdue" ? 0 : 1}${course.dueOn ?? "9999"}`;
  const focus = data.courses
    .filter((course) => statusOf(course, data.today) !== "Complete")
    .sort((a, b) => rank(a).localeCompare(rank(b)))[0];
  const next = focus?.lessons.find((lesson) => !lesson.completed);
  const count = (status: string) =>
    data.courses.filter((course) => statusOf(course, data.today) === status).length;

  if (!data.courses.length) {
    return (
      <div className="tl-wide">
        <DetailCard>
          <p className="tl-empty">
            No courses yet. Courses appear here when HR assigns them or you enrol from the{" "}
            <Link className="tl-link inline-flex" href={`${BASE}?tab=catalogue`}>
              catalogue
            </Link>
            .
          </p>
        </DetailCard>
      </div>
    );
  }

  return (
    <>
      <div className="tl-rail">
        <DetailCard>
          {focus && next ? (
            <div className="lr-hero">
              <div className="lr-split">
                <Chip status={statusOf(focus, data.today)} />
                {focus.dueOn && (
                  <span className="lr-due" data-late={focus.dueOn < data.today || undefined}>
                    Due {learningDate(focus.dueOn)}
                  </span>
                )}
              </div>
              <small>{focus.title}</small>
              <h2>{next.title}</h2>
              <p>
                Lesson {focus.lessons.indexOf(next) + 1} of {focus.lessons.length}
                {focus.duration && ` · ${focus.duration}`}
              </p>
              <Meter done={doneCount(focus)} total={focus.lessons.length} />
              <Link className="tl-primary" href={`${BASE}?course=${focus.id}&lesson=${next.id}`}>
                <ArrowRight /> {doneCount(focus) ? "Continue lesson" : "Start lesson"}
              </Link>
            </div>
          ) : (
            <div className="lr-hero">
              <h2>All your courses are complete</h2>
              <p>Browse the catalogue to find more learning.</p>
              <Link className="tl-outline" href={`${BASE}?tab=catalogue`}>
                Browse catalogue
              </Link>
            </div>
          )}
        </DetailCard>
        <DetailCard title="Your progress">
          <div className="lr-counts">
            <div>
              <strong>{count("Complete")}</strong>Completed
            </div>
            <div>
              <strong>{count("In progress") + count("Not started")}</strong>To do
            </div>
            <div>
              <strong>{count("Overdue")}</strong>Overdue
            </div>
          </div>
        </DetailCard>
      </div>
      <div className="tl-rail">
        <DetailCard title="My courses">
          {data.courses.map((course) => (
            <div className="lr-row" key={course.id}>
              <div className="lr-main">
                <b>{course.title}</b>
                <small>{facts(course)}</small>
                <Meter done={doneCount(course)} total={course.lessons.length} />
              </div>
              <Chip status={statusOf(course, data.today)} />
              <Link className="tl-outline" href={`${BASE}?course=${course.id}`}>
                Open
              </Link>
            </div>
          ))}
        </DetailCard>
        <Tip title="Your learning record stays with you">
          Completed courses keep their completion date. HR sees completion totals, not your quiz
          answers.
        </Tip>
      </div>
    </>
  );
}

function CourseDetail({
  course,
  today,
  initialLesson,
  action,
}: {
  course: EmployeeCourse;
  today: string;
  initialLesson?: string;
  action: ReturnType<typeof useLearningAction>;
}) {
  const [lessonId, setLessonId] = useState<string | null>(initialLesson ?? null);
  const [record, setRecord] = useState(false);
  const done = doneCount(course);
  const status = statusOf(course, today);
  const lesson = course.lessons.find((item) => item.id === lessonId);
  const index = lesson ? course.lessons.indexOf(lesson) : -1;
  // Only the next unfinished lesson can be opened for completion.
  const unlocked = (position: number) => position <= done;

  return (
    <>
      <Link className="tl-outline tl-wide w-fit" href={BASE}>
        <ChevronLeft /> Back to my learning
      </Link>
      <div className="tl-rail">
        <DetailCard>
          <div className="lr-hero">
            <div className="lr-split">
              <Chip
                status={course.status === "archived" ? "archived" : status}
                label={course.status === "archived" ? "Archived" : status}
              />
              <MandatoryTag mandatory={course.mandatory} />
            </div>
            <small>{course.category}</small>
            <h2>{course.title}</h2>
            {course.description && <p>{course.description}</p>}
            <p>{facts(course)}</p>
            <Meter done={done} total={course.lessons.length} />
          </div>
        </DetailCard>
        {course.completedOn && (
          <DetailCard title="Completion record">
            <p>
              Completed {learningDate(course.completedOn)} · {course.lessons.length} lessons
              {course.duration && ` · ${course.duration}`}
            </p>
            <div className="tl-actions mt-3">
              <button className="tl-outline" onClick={() => setRecord(true)}>
                View record
              </button>
            </div>
          </DetailCard>
        )}
      </div>
      <div className="tl-rail">
        <DetailCard title="Lessons">
          <div className="lr-lessons">
            {course.lessons.map((item, position) => {
              const state = item.completed ? "done" : unlocked(position) ? "next" : "locked";
              return (
                <button
                  key={item.id}
                  className="lr-lesson"
                  data-state={state}
                  disabled={state === "locked"}
                  onClick={() => setLessonId(item.id)}
                >
                  {state === "done" ? (
                    <CheckCircle2 />
                  ) : state === "next" ? (
                    <ArrowRight />
                  ) : (
                    <Clock />
                  )}
                  <span>
                    <b>
                      {position + 1}. {item.title}
                    </b>
                    <small>
                      {state === "done"
                        ? "Completed"
                        : state === "next"
                          ? item.questions.length
                            ? "Next · includes a knowledge check"
                            : "Next"
                          : "Unlocks after the previous lesson"}
                    </small>
                  </span>
                  {state !== "locked" && <ChevronRight />}
                </button>
              );
            })}
          </div>
        </DetailCard>
        <Tip title="Pass each knowledge check to continue">
          Some lessons end with a short check. Mark the lesson complete once you pass it.
        </Tip>
      </div>
      {lesson && unlocked(index) && (
        <LessonDialog
          key={lesson.id}
          course={course}
          index={index}
          action={action}
          close={() => setLessonId(null)}
        />
      )}
      {record && course.completedOn && (
        <TimeDialog title="Completion record" close={() => setRecord(false)}>
          <div className="lr-reader">
            <h3>{course.title}</h3>
            <p>
              Completed {learningDate(course.completedOn)}
              {"\n"}
              {course.lessons.length} lessons{course.duration && ` · ${course.duration}`}
              {"\n"}
              {course.category}
              {course.mandatory ? " · Mandatory" : ""}
            </p>
            <div className="tl-actions">
              <button className="tl-outline" onClick={() => window.print()}>
                Print record
              </button>
              <button className="tl-primary" onClick={() => setRecord(false)}>
                Done
              </button>
            </div>
          </div>
        </TimeDialog>
      )}
    </>
  );
}

function LessonDialog({
  course,
  index,
  action,
  close,
}: {
  course: EmployeeCourse;
  index: number;
  action: ReturnType<typeof useLearningAction>;
  close: () => void;
}) {
  const lesson = course.lessons[index]!;
  const { busy, error, run, setError } = action;
  const [answers, setAnswers] = useState<number[]>(() => lesson.questions.map(() => -1));
  const [passed, setPassed] = useState(!lesson.questions.length);
  const [feedback, setFeedback] = useState("");

  function check() {
    if (answers.some((answer) => answer < 0))
      return setError("Answer every question before checking.");
    run({ type: "check", lessonId: lesson.id, answers }, (result) => {
      setPassed(Boolean(result.passed));
      setFeedback(
        result.passed
          ? "All answers correct. You can mark this lesson complete."
          : `${result.correct} of ${result.total} correct. Review the lesson and try again.`,
      );
    });
  }

  return (
    <TimeDialog title={`Lesson ${index + 1} · ${course.title}`} busy={busy} close={close}>
      <div className="lr-reader">
        <small>
          {course.category} · {course.lessons.length} lessons
        </small>
        <h3>{lesson.title}</h3>
        {lesson.body && <p>{lesson.body}</p>}
        {lesson.resourceUrl && (
          <a
            className="tl-outline w-fit"
            href={lesson.resourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink /> Open resource
          </a>
        )}
        {lesson.questions.length > 0 && !lesson.completed && (
          <div className="lr-quiz">
            <b>Knowledge check</b>
            {lesson.questions.map((question, q) => (
              <fieldset key={question.id ?? q} disabled={busy || passed}>
                <legend>{question.prompt}</legend>
                {question.options.map((option, o) => (
                  <label key={o}>
                    <input
                      type="radio"
                      name={`q${q}`}
                      checked={answers[q] === o}
                      onChange={() => {
                        setAnswers((current) => current.map((value, i) => (i === q ? o : value)));
                        setFeedback("");
                      }}
                    />
                    {option}
                  </label>
                ))}
              </fieldset>
            ))}
            {!passed && (
              <button className="tl-outline" disabled={busy} onClick={check}>
                Check answers
              </button>
            )}
            {feedback && (
              <p className="tl-calc" role="status">
                {feedback}
              </p>
            )}
          </div>
        )}
        {error && (
          <p className="tl-error" role="alert">
            {error}
          </p>
        )}
        <div className="tl-actions">
          <button className="tl-outline" disabled={busy} onClick={close}>
            Close
          </button>
          {lesson.completed ? (
            <small>Completed</small>
          ) : (
            <button
              className="tl-primary"
              disabled={busy || !passed}
              onClick={() => run({ type: "complete", lessonId: lesson.id, answers }, close)}
            >
              <Check /> Mark lesson complete
            </button>
          )}
        </div>
      </div>
    </TimeDialog>
  );
}

function Catalogue({
  data,
  action,
}: {
  data: EmployeeLearningData;
  action: ReturnType<typeof useLearningAction>;
}) {
  const [filter, setFilter] = useState<string>("All");
  const shown = data.catalogue.filter((course) => filter === "All" || course.category === filter);
  const enrolled = data.courses.filter(
    (course) => course.status === "published" && (filter === "All" || course.category === filter),
  );
  return (
    <div className="tl-wide">
      <DetailCard title="Course catalogue">
        <div className="lr-filters">
          {["All", ...categories].map((item) => (
            <button key={item} aria-pressed={item === filter} onClick={() => setFilter(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className="lr-grid">
          {shown.map((course) => (
            <article className="lr-card" key={course.id}>
              <div className="lr-split">
                <MandatoryTag mandatory={course.mandatory} />
                {course.duration && <small>{course.duration}</small>}
              </div>
              <b>{course.title}</b>
              {course.description && <small>{course.description}</small>}
              <small>
                {course.category} · {course.lessonCount}{" "}
                {course.lessonCount === 1 ? "lesson" : "lessons"}
              </small>
              <button
                className="tl-outline"
                disabled={action.busy}
                onClick={() => action.run({ type: "enrol", courseId: course.id })}
              >
                Enrol
              </button>
            </article>
          ))}
          {enrolled.map((course) => (
            <article className="lr-card" key={course.id}>
              <div className="lr-split">
                <MandatoryTag mandatory={course.mandatory} />
                {course.duration && <small>{course.duration}</small>}
              </div>
              <b>{course.title}</b>
              <small>
                {course.category} · {course.lessons.length} lessons
              </small>
              <Link href={`${BASE}?course=${course.id}`} className="w-fit">
                <Chip status="Enrolled" />
              </Link>
            </article>
          ))}
        </div>
        {!shown.length && !enrolled.length && (
          <p className="tl-empty">No courses in this category yet.</p>
        )}
      </DetailCard>
    </div>
  );
}
