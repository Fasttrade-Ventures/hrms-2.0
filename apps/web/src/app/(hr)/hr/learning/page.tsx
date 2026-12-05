import { EmptyState } from "@hrms/ui";

import {
  addLessonAction,
  createCourseAction,
  enrolEmployeesAction,
} from "@/app/(hr)/hr/learning/actions";
import {
  HrCheckbox,
  HrField,
  HrTextarea,
  HrTextInput,
} from "@/components/hr/employees/form-fields";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  listLearningForHr,
  type HrCourse,
  type LearningEmployeeOption,
} from "@/lib/learning/service";

export default async function HrLearningPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, { courses, employees }] = await Promise.all([
    searchParams,
    listLearningForHr(),
  ]);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Create a course, add lessons, and enrol the people who should finish them."
        title="Learning"
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <CreateCourseForm employees={employees} />
      {courses.length === 0 ? (
        <Card className="py-0">
          <CardContent className="px-5 py-8">
            <EmptyState
              description="Use the form above. A course needs a title and at least one lesson."
              title="No courses yet"
              variant="flat"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {courses.map((course) => (
            <CourseCard course={course} employees={employees} key={course.id} />
          ))}
        </div>
      )}
    </div>
  );
}

function CreateCourseForm({ employees }: { employees: LearningEmployeeOption[] }) {
  return (
    <Card className="py-0">
      <CardHeader className="border-b px-5 py-4">
        <CardTitle>New course</CardTitle>
      </CardHeader>
      <CardContent className="px-5 py-4">
        <form action={createCourseAction} className="space-y-4">
          <HrField id="course-title" label="Course title">
            <HrTextInput id="course-title" name="title" required />
          </HrField>
          <HrField id="lesson-title" label="First lesson">
            <HrTextInput id="lesson-title" name="lessonTitle" required />
          </HrField>
          <HrField
            hint="Employees read this when they open the lesson."
            id="lesson-body"
            label="Lesson notes"
          >
            <HrTextarea id="lesson-body" name="lessonBody" />
          </HrField>
          <EmployeePicker employees={employees} idPrefix="new-course" />
          <Button type="submit">Create course</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function CourseCard({
  course,
  employees,
}: {
  course: HrCourse;
  employees: LearningEmployeeOption[];
}) {
  const enrolledIds = new Set(course.enrolments.map((enrolment) => enrolment.employeeId));
  const available = employees.filter((employee) => !enrolledIds.has(employee.id));

  return (
    <Card className="py-0">
      <CardHeader className="border-b px-5 py-4">
        <CardTitle>{course.title}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {course.lessons.length === 1 ? "1 lesson" : `${course.lessons.length} lessons`}
          {" · "}
          {course.enrolments.length === 1 ? "1 enrolled" : `${course.enrolments.length} enrolled`}
        </p>
      </CardHeader>
      <CardContent className="space-y-6 px-5 py-4">
        <ol className="space-y-3">
          {course.lessons.map((lesson, index) => (
            <li key={lesson.id}>
              <p className="text-sm font-medium text-foreground">
                {index + 1}. {lesson.title}
              </p>
              {lesson.body ? (
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                  {lesson.body}
                </p>
              ) : null}
            </li>
          ))}
        </ol>

        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Enrolments</p>
          {course.enrolments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nobody is enrolled yet.</p>
          ) : (
            <ul className="space-y-2">
              {course.enrolments.map((enrolment) => (
                <li className="flex items-center justify-between gap-3" key={enrolment.employeeId}>
                  <span className="text-sm text-foreground">{enrolment.fullName}</span>
                  {enrolment.progress ? (
                    <Badge variant={enrolment.progress.complete ? "success" : "outline"}>
                      {enrolment.progress.percent}%
                    </Badge>
                  ) : (
                    <span className="text-sm text-muted-foreground">No lessons</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <form action={addLessonAction} className="space-y-3 border-t pt-4">
          <input name="courseId" type="hidden" value={course.id} />
          <HrField id={`add-lesson-${course.id}`} label="Add a lesson">
            <HrTextInput id={`add-lesson-${course.id}`} name="lessonTitle" required />
          </HrField>
          <HrTextarea aria-label="Lesson notes" name="lessonBody" placeholder="Lesson notes" />
          <Button type="submit" variant="outline">
            Add lesson
          </Button>
        </form>

        <form action={enrolEmployeesAction} className="space-y-3 border-t pt-4">
          <input name="courseId" type="hidden" value={course.id} />
          <p className="text-sm font-medium text-foreground">Enrol employees</p>
          {employees.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active employees to enrol.</p>
          ) : available.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Every active employee is already enrolled.
            </p>
          ) : (
            <>
              <EmployeePicker employees={available} idPrefix={course.id} />
              <Button type="submit" variant="outline">
                Enrol selected
              </Button>
            </>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

function EmployeePicker({
  employees,
  idPrefix,
}: {
  employees: LearningEmployeeOption[];
  idPrefix: string;
}) {
  if (employees.length === 0) {
    return <p className="text-sm text-muted-foreground">No active employees to enrol.</p>;
  }

  return (
    <fieldset className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-input p-3">
      <legend className="px-1 text-[13px] font-medium text-foreground">Employees</legend>
      {employees.map((employee) => (
        <HrCheckbox
          id={`${idPrefix}-${employee.id}`}
          key={employee.id}
          label={`${employee.fullName} · ${employee.employeeNumber}`}
          name="employeeId"
          value={employee.id}
        />
      ))}
    </fieldset>
  );
}
