import { EmptyState } from "@hrms/ui";

import { completeLessonAction } from "@/app/(employee)/employee/learning/actions";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listLearningForEmployee, type EmployeeCourse } from "@/lib/learning/service";

export default async function EmployeeLearningPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, courses] = await Promise.all([searchParams, listLearningForEmployee()]);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Open each course you are enrolled in and mark a lesson done when you finish it."
        title="Learning"
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {courses.length === 0 ? (
        <Card className="py-0">
          <CardContent className="px-5 py-8">
            <EmptyState
              description="When HR enrols you, the lessons show up here."
              title="No courses yet"
              variant="flat"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {courses.map((course) => (
            <CourseCard course={course} key={course.id} />
          ))}
        </div>
      )}
    </div>
  );
}

function CourseCard({ course }: { course: EmployeeCourse }) {
  return (
    <Card className="py-0">
      <CardHeader className="gap-3 border-b px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{course.title}</CardTitle>
          {course.progress?.complete ? <Badge variant="success">Complete</Badge> : null}
        </div>
        {course.progress ? (
          <Progress percent={course.progress.percent} />
        ) : (
          <p className="text-sm text-muted-foreground">This course has no lessons yet.</p>
        )}
      </CardHeader>
      <CardContent className="space-y-4 px-5 py-4">
        {course.lessons.map((lesson, index) => (
          <article className="space-y-3 border-b pb-4 last:border-b-0 last:pb-0" key={lesson.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="text-sm font-medium text-foreground">
                {index + 1}. {lesson.title}
              </p>
              {lesson.completed ? <Badge variant="success">Done</Badge> : null}
            </div>
            {lesson.body ? (
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{lesson.body}</p>
            ) : null}
            {lesson.completed ? null : (
              <form action={completeLessonAction}>
                <input name="lessonId" type="hidden" value={lesson.id} />
                <Button size="sm" type="submit">
                  Mark done
                </Button>
              </form>
            )}
          </article>
        ))}
      </CardContent>
    </Card>
  );
}

function Progress({ percent }: { percent: number }) {
  return (
    <div className="space-y-1.5">
      <div
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
      >
        <div className="h-full bg-[var(--accent-primary)]" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-sm text-muted-foreground">{percent}% complete</p>
    </div>
  );
}
