"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DetailCard } from "@/components/employee/detail";
import { ArrowDown, ArrowUp, Check, ChevronLeft, Trash2 } from "@/components/portal/product-icons";
import {
  categories,
  type CourseDraft,
  type CourseStatus,
  type DraftLesson,
  type HrCourse,
  type HrLearningData,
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

const BASE = "/hr/learning";
const tabs: [string, string][] = [
  ["Courses", BASE],
  ["Assignments", `${BASE}?tab=assignments`],
  ["Completion", `${BASE}?tab=completion`],
];
const statusLabel: Record<CourseStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};
const percent = (done: number, total: number) => (total ? Math.round((100 * done) / total) : 0);

export function AdminLearning({
  data,
  tab,
  edit,
}: {
  data: HrLearningData;
  tab: "courses" | "assignments" | "completion";
  edit?: string;
}) {
  const action = useLearningAction();
  const editing = edit === "new" ? null : data.courses.find((course) => course.id === edit);
  if (edit && (edit === "new" || editing)) {
    return <CourseEditor key={edit} course={editing ?? null} action={action} />;
  }
  return (
    <LearningPage
      title="Learning"
      subtitle="Create courses, assign training and track completion."
      tabs={tabs}
      current={
        tab === "assignments" ? "Assignments" : tab === "completion" ? "Completion" : "Courses"
      }
      notice={action.notice}
      action={
        <Link className="tl-primary" href={`${BASE}?edit=new`}>
          + New course
        </Link>
      }
    >
      {action.error && (
        <p className="tl-wide tl-error" role="alert">
          {action.error}
        </p>
      )}
      {tab === "assignments" ? (
        <Assignments data={data} action={action} />
      ) : tab === "completion" ? (
        <Completion data={data} />
      ) : (
        <Courses data={data} />
      )}
    </LearningPage>
  );
}

function Courses({ data }: { data: HrLearningData }) {
  return (
    <>
      <div className="tl-rail">
        <DetailCard title="Courses">
          {data.courses.map((course) => (
            <div className="lr-row" key={course.id}>
              <div className="lr-main">
                <b>{course.title}</b>
                <small>
                  {course.category} · {course.lessons.length}{" "}
                  {course.lessons.length === 1 ? "lesson" : "lessons"} ·{" "}
                  {course.mandatory ? "Mandatory" : "Optional"}
                  {course.enrolled > 0 && ` · ${course.completed} of ${course.enrolled} complete`}
                </small>
              </div>
              <Chip status={course.status} label={statusLabel[course.status]} />
              <Link className="tl-outline" href={`${BASE}?edit=${course.id}`}>
                Edit
              </Link>
            </div>
          ))}
          {!data.courses.length && (
            <p className="tl-empty">No courses yet. Create one with New course.</p>
          )}
        </DetailCard>
      </div>
      <div className="tl-rail">
        <Tip title="Drafts stay hidden">
          Draft courses are visible only to HR. Archived courses leave the catalogue but stay in
          employees’ records.
        </Tip>
      </div>
    </>
  );
}

const blankLesson = (): DraftLesson => ({ title: "", body: "", resourceUrl: "", questions: [] });

function toDraft(course: HrCourse | null): CourseDraft {
  if (!course) {
    return {
      title: "",
      description: "",
      category: "General",
      duration: "",
      mandatory: false,
      status: "draft",
      lessons: [blankLesson()],
    };
  }
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    category: course.category,
    duration: course.duration,
    mandatory: course.mandatory,
    status: course.status,
    lessons: course.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      body: lesson.body,
      resourceUrl: lesson.resourceUrl ?? "",
      questions: lesson.questions.map((question) => ({
        prompt: question.prompt,
        options: question.options,
        answer: question.answer ?? 0,
      })),
    })),
  };
}

function CourseEditor({
  course,
  action,
}: {
  course: HrCourse | null;
  action: ReturnType<typeof useLearningAction>;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<CourseDraft>(() => toDraft(course));
  const set = (patch: Partial<CourseDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const setLesson = (index: number, patch: Partial<DraftLesson>) =>
    set({
      lessons: draft.lessons.map((lesson, i) => (i === index ? { ...lesson, ...patch } : lesson)),
    });
  const [open, setOpen] = useState<number | null>(course ? null : 0);
  const move = (index: number, by: number) => {
    const lessons = [...draft.lessons];
    [lessons[index], lessons[index + by]] = [lessons[index + by]!, lessons[index]!];
    set({ lessons });
    if (open === index) setOpen(index + by);
    else if (open === index + by) setOpen(index);
  };
  const hasTitle = Boolean(draft.title.trim());
  const hasLesson = draft.lessons.some((lesson) => lesson.title.trim());
  const hasQuiz = draft.lessons.some((lesson) => lesson.questions.length);

  function save(status: CourseStatus) {
    if (!hasTitle) return action.setError("Enter a course title.");
    const untitled = draft.lessons.findIndex((lesson) => !lesson.title.trim());
    if (untitled >= 0) {
      setOpen(untitled);
      return action.setError("Give every lesson a title, or delete empty lessons.");
    }
    const incomplete = draft.lessons.findIndex((lesson) =>
      lesson.questions.some(
        (question) => !question.prompt.trim() || question.options.some((option) => !option.trim()),
      ),
    );
    if (incomplete >= 0) {
      setOpen(incomplete);
      return action.setError("Complete every question and answer option.");
    }
    action.run({ type: "save", course: { ...draft, status } }, (result) => {
      if (status === "draft" && !draft.id && result.id) router.replace(`${BASE}?edit=${result.id}`);
      else if (status !== "draft") router.push(BASE);
      else set({ status });
    });
  }

  return (
    <LearningPage
      title="Course editor"
      subtitle={
        course ? `Editing ${course.title}` : "New course · saved as a draft until you publish"
      }
      tabs={[]}
      current="Courses"
      notice={action.notice}
    >
      <Link className="tl-outline tl-wide w-fit" href={BASE}>
        <ChevronLeft /> Back to courses
      </Link>
      <fieldset className="tl-rail" disabled={action.busy}>
        <DetailCard title="Course details">
          <div className="lr-form">
            <label className="tl-field">
              Course title
              <input
                value={draft.title}
                maxLength={160}
                onChange={(event) => set({ title: event.target.value })}
                placeholder="e.g. PDPA awareness"
              />
            </label>
            <label className="tl-field">
              Description
              <textarea
                rows={3}
                maxLength={1000}
                value={draft.description}
                onChange={(event) => set({ description: event.target.value })}
              />
            </label>
            <label className="tl-field">
              Category
              <select
                value={draft.category}
                onChange={(event) =>
                  set({ category: event.target.value as CourseDraft["category"] })
                }
              >
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="tl-field">
              Estimated duration
              <input
                value={draft.duration}
                maxLength={40}
                placeholder="e.g. 45 min"
                onChange={(event) => set({ duration: event.target.value })}
              />
            </label>
            <label className="lr-switch">
              <input
                type="checkbox"
                checked={draft.mandatory}
                onChange={(event) => set({ mandatory: event.target.checked })}
              />
              Mandatory for assigned employees
            </label>
          </div>
        </DetailCard>
        <DetailCard title="Lessons">
          {draft.lessons.map((lesson, index) => (
            <div
              className="lr-lesson-edit"
              data-open={open === index || undefined}
              key={lesson.id ?? `new-${index}`}
            >
              <header>
                <span className="lr-num">{index + 1}</span>
                <div className="lr-main">
                  <b>{lesson.title.trim() || "Untitled lesson"}</b>
                  <small>
                    {lesson.questions.length
                      ? `Knowledge check · ${lesson.questions.length} question${lesson.questions.length > 1 ? "s" : ""}`
                      : "No knowledge check"}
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
                  aria-label="Move lesson up"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp className="size-4" />
                </button>
                <button
                  type="button"
                  className="lr-icon"
                  aria-label="Move lesson down"
                  disabled={index === draft.lessons.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="size-4" />
                </button>
                <button
                  type="button"
                  className="lr-icon"
                  data-danger
                  aria-label="Delete lesson"
                  onClick={() => {
                    if (
                      lesson.id &&
                      course?.enrolled &&
                      !window.confirm(
                        "Delete this lesson? Employees’ progress on it will be removed.",
                      )
                    )
                      return;
                    set({ lessons: draft.lessons.filter((_, i) => i !== index) });
                    setOpen(
                      open === index ? null : open !== null && open > index ? open - 1 : open,
                    );
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              </header>
              {open === index && (
                <>
                  <label className="tl-field">
                    Title
                    <input
                      value={lesson.title}
                      maxLength={160}
                      onChange={(event) => setLesson(index, { title: event.target.value })}
                    />
                  </label>
                  <label className="tl-field">
                    Lesson content
                    <textarea
                      rows={4}
                      maxLength={20000}
                      value={lesson.body}
                      onChange={(event) => setLesson(index, { body: event.target.value })}
                    />
                  </label>
                  <label className="tl-field">
                    Resource link (optional)
                    <input
                      type="url"
                      value={lesson.resourceUrl}
                      maxLength={500}
                      placeholder="https://"
                      onChange={(event) => setLesson(index, { resourceUrl: event.target.value })}
                    />
                  </label>
                  {lesson.questions.map((question, q) => (
                    <div className="lr-question" key={q}>
                      <div className="lr-split">
                        <b>Question {q + 1}</b>
                        <button
                          type="button"
                          className="tl-link"
                          onClick={() =>
                            setLesson(index, {
                              questions: lesson.questions.filter((_, i) => i !== q),
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                      <input
                        aria-label={`Question ${q + 1}`}
                        value={question.prompt}
                        maxLength={300}
                        placeholder="Question"
                        onChange={(event) =>
                          setLesson(index, {
                            questions: lesson.questions.map((item, i) =>
                              i === q ? { ...item, prompt: event.target.value } : item,
                            ),
                          })
                        }
                      />
                      {question.options.map((option, o) => (
                        <div className="lr-option" key={o}>
                          <input
                            type="radio"
                            name={`answer-${index}-${q}`}
                            aria-label={`Mark option ${o + 1} correct`}
                            checked={question.answer === o}
                            onChange={() =>
                              setLesson(index, {
                                questions: lesson.questions.map((item, i) =>
                                  i === q ? { ...item, answer: o } : item,
                                ),
                              })
                            }
                          />
                          <input
                            type="text"
                            aria-label={`Option ${o + 1}`}
                            value={option}
                            maxLength={200}
                            placeholder={`Option ${o + 1}`}
                            onChange={(event) =>
                              setLesson(index, {
                                questions: lesson.questions.map((item, i) =>
                                  i === q
                                    ? {
                                        ...item,
                                        options: item.options.map((value, j) =>
                                          j === o ? event.target.value : value,
                                        ),
                                      }
                                    : item,
                                ),
                              })
                            }
                          />
                          {question.options.length > 2 && (
                            <button
                              type="button"
                              className="lr-icon"
                              aria-label={`Remove option ${o + 1}`}
                              onClick={() =>
                                setLesson(index, {
                                  questions: lesson.questions.map((item, i) =>
                                    i === q
                                      ? {
                                          ...item,
                                          options: item.options.filter((_, j) => j !== o),
                                          answer:
                                            item.answer === o
                                              ? 0
                                              : item.answer > o
                                                ? item.answer - 1
                                                : item.answer,
                                        }
                                      : item,
                                  ),
                                })
                              }
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                      <small>Select the correct answer.</small>
                      {question.options.length < 5 && (
                        <button
                          type="button"
                          className="tl-link w-fit"
                          onClick={() =>
                            setLesson(index, {
                              questions: lesson.questions.map((item, i) =>
                                i === q ? { ...item, options: [...item.options, ""] } : item,
                              ),
                            })
                          }
                        >
                          + Add option
                        </button>
                      )}
                    </div>
                  ))}
                  {lesson.questions.length < 10 && (
                    <button
                      type="button"
                      className="tl-link w-fit"
                      onClick={() =>
                        setLesson(index, {
                          questions: [
                            ...lesson.questions,
                            { prompt: "", options: ["", ""], answer: 0 },
                          ],
                        })
                      }
                    >
                      + Add knowledge check question
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
          {draft.lessons.length < 50 && (
            <div className="tl-actions mt-3">
              <button
                type="button"
                className="tl-outline"
                onClick={() => {
                  set({ lessons: [...draft.lessons, blankLesson()] });
                  setOpen(draft.lessons.length);
                }}
              >
                + Add lesson
              </button>
            </div>
          )}
        </DetailCard>
      </fieldset>
      <fieldset className="tl-rail" disabled={action.busy}>
        <DetailCard title="Before you publish">
          <ul className="lr-check">
            <li data-ok={hasTitle || undefined}>{hasTitle ? "✓" : "○"} Course title</li>
            <li data-ok={hasLesson || undefined}>{hasLesson ? "✓" : "○"} At least one lesson</li>
            <li data-ok={hasQuiz || undefined}>{hasQuiz ? "✓" : "○"} Knowledge check (optional)</li>
          </ul>
          <p className="mb-3">
            <Chip
              status={draft.status}
              label={`Currently ${statusLabel[draft.status].toLowerCase()}`}
            />
          </p>
          {action.error && (
            <p className="tl-error mb-3" role="alert">
              {action.error}
            </p>
          )}
          <div className="tl-actions flex-wrap">
            <button type="button" className="tl-outline" onClick={() => save("draft")}>
              Save draft
            </button>
            <button
              type="button"
              className="tl-primary"
              disabled={!hasTitle || !hasLesson}
              onClick={() => save("published")}
            >
              <Check /> {draft.status === "published" ? "Save and keep published" : "Publish"}
            </button>
            {draft.id && draft.status !== "archived" && (
              <button type="button" className="tl-outline" onClick={() => save("archived")}>
                Archive
              </button>
            )}
          </div>
        </DetailCard>
        <Tip title="Answers stay private">
          Employees never receive the correct answers. Their answers are checked on the server.
        </Tip>
      </fieldset>
    </LearningPage>
  );
}

function Assignments({
  data,
  action,
}: {
  data: HrLearningData;
  action: ReturnType<typeof useLearningAction>;
}) {
  const published = data.courses.filter((course) => course.status === "published");
  const [courseId, setCourseId] = useState(published[0]?.id ?? "");
  const [audience, setAudience] = useState<"all" | "department" | "people">("all");
  const [departmentId, setDepartmentId] = useState(data.departments[0]?.id ?? "");
  const [people, setPeople] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [notify, setNotify] = useState(true);
  const count =
    audience === "all"
      ? data.employees.length
      : audience === "department"
        ? data.employees.filter((employee) => employee.departmentId === departmentId).length
        : people.length;
  const matches = data.employees.filter((employee) =>
    `${employee.name} ${employee.number}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <>
      <fieldset className="tl-rail" disabled={action.busy}>
        <DetailCard title="Assign a course">
          {!published.length ? (
            <p className="tl-empty">Publish a course before assigning it.</p>
          ) : (
            <form
              className="lr-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!count) return action.setError("Choose at least one employee.");
                action.run(
                  {
                    type: "assign",
                    courseId,
                    audience,
                    departmentId: audience === "department" ? departmentId : undefined,
                    employeeIds: audience === "people" ? people : undefined,
                    dueOn: dueOn || undefined,
                    notify,
                  },
                  () => setPeople([]),
                );
              }}
            >
              <label className="tl-field">
                Course
                <select value={courseId} onChange={(event) => setCourseId(event.target.value)}>
                  {published.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                      {course.mandatory ? " · Mandatory" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <b>Who should take it?</b>
              <div className="lr-filters">
                {(
                  [
                    ["all", "All active employees"],
                    ["department", "A department"],
                    ["people", "Selected people"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={audience === key}
                    disabled={key === "department" && !data.departments.length}
                    onClick={() => setAudience(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {audience === "department" && (
                <label className="tl-field">
                  Department
                  <select
                    value={departmentId}
                    onChange={(event) => setDepartmentId(event.target.value)}
                  >
                    {data.departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {audience === "people" && (
                <div className="tl-field">
                  People
                  <input
                    type="search"
                    value={search}
                    placeholder="Search by name or number"
                    onChange={(event) => setSearch(event.target.value)}
                  />
                  <div className="max-h-56 overflow-y-auto">
                    {matches.map((employee) => (
                      <label className="lr-switch py-1.5" key={employee.id}>
                        <input
                          type="checkbox"
                          checked={people.includes(employee.id)}
                          onChange={(event) =>
                            setPeople((current) =>
                              event.target.checked
                                ? [...current, employee.id]
                                : current.filter((id) => id !== employee.id),
                            )
                          }
                        />
                        {employee.name} · {employee.number}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <label className="tl-field">
                Due date (optional)
                <input
                  type="date"
                  value={dueOn}
                  min={data.today}
                  onChange={(event) => setDueOn(event.target.value)}
                />
              </label>
              <label className="lr-switch">
                <input
                  type="checkbox"
                  checked={notify}
                  onChange={(event) => setNotify(event.target.checked)}
                />
                Send an in-app notification
              </label>
              <p className="lr-note">
                This assigns the course to {count} {count === 1 ? "employee" : "employees"}. People
                already enrolled get the new due date.
              </p>
              <div className="tl-actions">
                <button className="tl-primary" disabled={!count || !courseId}>
                  Assign course
                </button>
              </div>
            </form>
          )}
        </DetailCard>
      </fieldset>
      <div className="tl-rail">
        <DetailCard title="Recent assignments">
          {data.assignments.map((assignment) => (
            <div className="lr-row" key={assignment.id}>
              <div className="lr-main">
                <b>{assignment.course}</b>
                <small>
                  {assignment.audience === "all"
                    ? "All active employees"
                    : assignment.audience === "department"
                      ? (assignment.department ?? "Department")
                      : "Selected people"}{" "}
                  · {assignment.count} {assignment.count === 1 ? "person" : "people"}
                  {assignment.dueOn && ` · Due ${learningDate(assignment.dueOn)}`}
                </small>
              </div>
            </div>
          ))}
          {!data.assignments.length && <p className="tl-empty">No assignments yet.</p>}
        </DetailCard>
      </div>
    </>
  );
}

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function Completion({ data }: { data: HrLearningData }) {
  const overdue = data.completion.reduce((sum, row) => sum + row.overdue, 0);
  const courses = data.courses.filter((course) => course.status !== "draft" && course.enrolled > 0);

  function exportCsv() {
    const rows = [
      ["Course", "Mandatory", "Enrolled", "Completed", "Overdue", "Completion %"],
      ...courses.map((course) => [
        course.title,
        course.mandatory ? "Yes" : "No",
        course.enrolled,
        course.completed,
        course.overdue,
        percent(course.completed, course.enrolled),
      ]),
      [],
      ["Department (mandatory courses)", "", "Assigned", "Completed", "Overdue", "Completion %"],
      ...data.completion.map((row) => [
        row.name,
        "",
        row.total,
        row.completed,
        row.overdue,
        percent(row.completed, row.total),
      ]),
    ];
    const blob = new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `learning-completion-${data.today}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <>
      <div className="tl-rail">
        <DetailCard title="Mandatory completion by department">
          {data.completion.map((row) => (
            <div className="lr-row" key={row.name}>
              <div className="lr-main">
                <div className="lr-split">
                  <b>{row.name}</b>
                  <small>
                    {row.completed} of {row.total} · {percent(row.completed, row.total)}%
                  </small>
                </div>
                <Meter done={row.completed} total={row.total} />
              </div>
            </div>
          ))}
          {!data.completion.length && (
            <p className="tl-empty">Assign a mandatory course to see department completion.</p>
          )}
        </DetailCard>
        <DetailCard title="Course completion">
          {courses.map((course) => (
            <div className="lr-row" key={course.id}>
              <div className="lr-main">
                <b>{course.title}</b>
                <small>
                  {course.completed} of {course.enrolled} completed
                  {course.overdue > 0 && ` · ${course.overdue} overdue`}
                </small>
                <Meter done={course.completed} total={course.enrolled} />
              </div>
              <MandatoryTag mandatory={course.mandatory} />
              <span className="lr-tag">{percent(course.completed, course.enrolled)}%</span>
            </div>
          ))}
          {!courses.length && <p className="tl-empty">No enrolments yet.</p>}
          {courses.length > 0 && (
            <div className="tl-actions mt-3">
              <button className="tl-outline" onClick={exportCsv}>
                Export CSV
              </button>
            </div>
          )}
        </DetailCard>
      </div>
      <div className="tl-rail">
        <DetailCard title="Overdue" highlight>
          <div className="lr-counts">
            <div>
              <strong>{overdue}</strong>Mandatory overdue
            </div>
            <div>
              <strong>{data.completion.reduce((sum, row) => sum + row.completed, 0)}</strong>
              Mandatory complete
            </div>
          </div>
        </DetailCard>
        <Tip title="Individual answers are not shown">
          HR sees completion totals. Knowledge check answers are checked when submitted and never
          stored.
        </Tip>
      </div>
    </>
  );
}
