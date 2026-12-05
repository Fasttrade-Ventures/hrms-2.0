import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { courseProgress } from "@hrms/domain";

import { requireRole } from "@/lib/auth/session";
import {
  requireOrganizationId,
  requireOrganizationIdForWrite,
} from "@/lib/auth/organization-context";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { createAdminClient } from "@/lib/supabase/admin";

const HR_PATH = "/hr/learning";
const EMPLOYEE_PATH = "/employee/learning";

export type LearningEmployeeOption = {
  id: string;
  fullName: string;
  employeeNumber: string;
};

export type HrLesson = {
  id: string;
  title: string;
  body: string;
  sortOrder: number;
};

export type HrEnrolment = {
  employeeId: string;
  fullName: string;
  progress: { complete: boolean; percent: number } | null;
};

export type HrCourse = {
  id: string;
  title: string;
  lessons: HrLesson[];
  enrolments: HrEnrolment[];
};

export type EmployeeLesson = {
  id: string;
  title: string;
  body: string;
  completed: boolean;
};

export type EmployeeCourse = {
  id: string;
  title: string;
  lessons: EmployeeLesson[];
  progress: { complete: boolean; percent: number } | null;
};

type LessonRow = {
  id: string;
  course_id: string;
  title: string;
  body: string;
  sort_order: number;
};

type EnrolmentRow = {
  course_id: string;
  employee_id: string;
  enrolled_at: string;
};

type CompletionRow = {
  lesson_id: string;
  employee_id: string;
};

type EmployeeRow = {
  id: string;
  full_name: string;
  employee_number: string;
  status: string;
};

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function done(path: string): never {
  revalidatePath(HR_PATH);
  revalidatePath(EMPLOYEE_PATH);
  redirect(path);
}

function textField(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function employeeIdsFromForm(formData: FormData): string[] {
  return [
    ...new Set(
      formData
        .getAll("employeeId")
        .map((value) => String(value).trim())
        .filter(Boolean),
    ),
  ];
}

function progressFor(
  lessonCount: number,
  completedCount: number,
): { complete: boolean; percent: number } | null {
  if (lessonCount < 1) return null;
  return courseProgress({ lessonCount, completedCount });
}

async function requireHrWrite(): Promise<string> {
  await requireRole("hr_administrator");
  return requireOrganizationIdForWrite();
}

async function employeesInOrganization(organizationId: string, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employees")
    .select("id")
    .eq("organization_id", organizationId)
    .in("id", ids);
  if (error) fail(HR_PATH, error.message);
  const found = new Set((data ?? []).map((row) => row.id as string));
  if (ids.some((id) => !found.has(id))) {
    fail(HR_PATH, "One or more employees are not in this organization.");
  }
  return ids;
}

export async function listLearningForHr(): Promise<{
  courses: HrCourse[];
  employees: LearningEmployeeOption[];
}> {
  await requireRole("hr_administrator");
  const organizationId = await requireOrganizationId();
  const admin = createAdminClient();

  const [coursesResult, lessonsResult, enrolmentsResult, completionsResult, employeesResult] =
    await Promise.all([
      admin
        .from("courses")
        .select("id, title, created_at")
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false }),
      admin
        .from("course_lessons")
        .select("id, course_id, title, body, sort_order")
        .eq("organization_id", organizationId)
        .order("sort_order"),
      admin
        .from("course_enrolments")
        .select("course_id, employee_id, enrolled_at")
        .eq("organization_id", organizationId),
      admin
        .from("lesson_completions")
        .select("lesson_id, employee_id")
        .eq("organization_id", organizationId),
      admin
        .from("employees")
        .select("id, full_name, employee_number, status")
        .eq("organization_id", organizationId)
        .order("full_name"),
    ]);

  if (coursesResult.error) throw new Error(coursesResult.error.message);
  if (lessonsResult.error) throw new Error(lessonsResult.error.message);
  if (enrolmentsResult.error) throw new Error(enrolmentsResult.error.message);
  if (completionsResult.error) throw new Error(completionsResult.error.message);
  if (employeesResult.error) throw new Error(employeesResult.error.message);

  const lessons = (lessonsResult.data ?? []) as LessonRow[];
  const enrolments = (enrolmentsResult.data ?? []) as EnrolmentRow[];
  const completions = (completionsResult.data ?? []) as CompletionRow[];
  const employees = (employeesResult.data ?? []) as EmployeeRow[];
  const names = new Map(employees.map((employee) => [employee.id, employee.full_name]));
  const done = new Set(completions.map((row) => `${row.employee_id}:${row.lesson_id}`));

  const courses = ((coursesResult.data ?? []) as Array<{ id: string; title: string }>).map(
    (course) => {
      const courseLessons = lessons
        .filter((lesson) => lesson.course_id === course.id)
        .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title))
        .map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          body: lesson.body,
          sortOrder: lesson.sort_order,
        }));
      const courseEnrolments = enrolments
        .filter((enrolment) => enrolment.course_id === course.id)
        .sort((a, b) =>
          (names.get(a.employee_id) ?? "").localeCompare(names.get(b.employee_id) ?? ""),
        )
        .map((enrolment) => {
          const completedCount = courseLessons.filter((lesson) =>
            done.has(`${enrolment.employee_id}:${lesson.id}`),
          ).length;
          return {
            employeeId: enrolment.employee_id,
            fullName: names.get(enrolment.employee_id) ?? "Former employee",
            progress: progressFor(courseLessons.length, completedCount),
          };
        });
      return {
        id: course.id,
        title: course.title,
        lessons: courseLessons,
        enrolments: courseEnrolments,
      };
    },
  );

  return {
    courses,
    employees: employees
      .filter((employee) => employee.status === "active")
      .map((employee) => ({
        id: employee.id,
        fullName: employee.full_name,
        employeeNumber: employee.employee_number,
      })),
  };
}

export async function listLearningForEmployee(): Promise<EmployeeCourse[]> {
  const { organizationId, employeeId } = await requireEmployeeContext();
  const admin = createAdminClient();

  const { data: enrolmentRows, error: enrolmentError } = await admin
    .from("course_enrolments")
    .select("course_id, enrolled_at")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .order("enrolled_at", { ascending: false });
  if (enrolmentError) throw new Error(enrolmentError.message);

  const courseIds = ((enrolmentRows ?? []) as Array<{ course_id: string }>).map(
    (row) => row.course_id,
  );
  if (courseIds.length === 0) return [];

  const [coursesResult, lessonsResult, completionsResult] = await Promise.all([
    admin
      .from("courses")
      .select("id, title")
      .eq("organization_id", organizationId)
      .in("id", courseIds),
    admin
      .from("course_lessons")
      .select("id, course_id, title, body, sort_order")
      .eq("organization_id", organizationId)
      .in("course_id", courseIds)
      .order("sort_order"),
    admin
      .from("lesson_completions")
      .select("lesson_id")
      .eq("organization_id", organizationId)
      .eq("employee_id", employeeId),
  ]);
  if (coursesResult.error) throw new Error(coursesResult.error.message);
  if (lessonsResult.error) throw new Error(lessonsResult.error.message);
  if (completionsResult.error) throw new Error(completionsResult.error.message);

  const titles = new Map(
    ((coursesResult.data ?? []) as Array<{ id: string; title: string }>).map((course) => [
      course.id,
      course.title,
    ]),
  );
  const lessons = (lessonsResult.data ?? []) as LessonRow[];
  const completedIds = new Set(
    ((completionsResult.data ?? []) as Array<{ lesson_id: string }>).map((row) => row.lesson_id),
  );

  return courseIds
    .filter((courseId) => titles.has(courseId))
    .map((courseId) => {
      const courseLessons = lessons
        .filter((lesson) => lesson.course_id === courseId)
        .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title))
        .map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          body: lesson.body,
          completed: completedIds.has(lesson.id),
        }));
      const completedCount = courseLessons.filter((lesson) => lesson.completed).length;
      return {
        id: courseId,
        title: titles.get(courseId) ?? "Course",
        lessons: courseLessons,
        progress: progressFor(courseLessons.length, completedCount),
      };
    });
}

export async function createCourse(formData: FormData): Promise<void> {
  const organizationId = await requireHrWrite();
  const title = textField(formData, "title");
  const lessonTitle = textField(formData, "lessonTitle");
  const lessonBody = textField(formData, "lessonBody");
  if (!title) fail(HR_PATH, "Enter a course title.");
  if (!lessonTitle) fail(HR_PATH, "A course needs at least one lesson.");

  const employeeIds = await employeesInOrganization(organizationId, employeeIdsFromForm(formData));
  const admin = createAdminClient();
  const { data: course, error } = await admin
    .from("courses")
    .insert({ organization_id: organizationId, title })
    .select("id")
    .single();
  if (error || !course) fail(HR_PATH, error?.message ?? "Could not create the course.");

  const { error: lessonError } = await admin.from("course_lessons").insert({
    organization_id: organizationId,
    course_id: course.id,
    title: lessonTitle,
    body: lessonBody,
    sort_order: 0,
  });
  if (lessonError) {
    await admin.from("courses").delete().eq("id", course.id).eq("organization_id", organizationId);
    fail(HR_PATH, lessonError.message);
  }

  if (employeeIds.length > 0) {
    const { error: enrolError } = await admin.from("course_enrolments").insert(
      employeeIds.map((employeeId) => ({
        organization_id: organizationId,
        course_id: course.id,
        employee_id: employeeId,
      })),
    );
    if (enrolError) fail(HR_PATH, enrolError.message);
  }

  done(HR_PATH);
}

export async function addLesson(formData: FormData): Promise<void> {
  const organizationId = await requireHrWrite();
  const courseId = textField(formData, "courseId");
  const title = textField(formData, "lessonTitle");
  const body = textField(formData, "lessonBody");
  if (!courseId) fail(HR_PATH, "Course is required.");
  if (!title) fail(HR_PATH, "Enter a lesson title.");

  const admin = createAdminClient();
  const { data: course, error: courseError } = await admin
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (courseError) fail(HR_PATH, courseError.message);
  if (!course) fail(HR_PATH, "Course not found.");

  const { data: existing, error: existingError } = await admin
    .from("course_lessons")
    .select("sort_order")
    .eq("organization_id", organizationId)
    .eq("course_id", courseId);
  if (existingError) fail(HR_PATH, existingError.message);
  const nextOrder =
    ((existing ?? []) as Array<{ sort_order: number }>).reduce(
      (max, lesson) => Math.max(max, lesson.sort_order),
      -1,
    ) + 1;

  const { error } = await admin.from("course_lessons").insert({
    organization_id: organizationId,
    course_id: courseId,
    title,
    body,
    sort_order: nextOrder,
  });
  if (error) fail(HR_PATH, error.message);

  done(HR_PATH);
}

export async function enrolEmployees(formData: FormData): Promise<void> {
  const organizationId = await requireHrWrite();
  const courseId = textField(formData, "courseId");
  const employeeIds = await employeesInOrganization(organizationId, employeeIdsFromForm(formData));
  if (!courseId) fail(HR_PATH, "Course is required.");
  if (employeeIds.length === 0) fail(HR_PATH, "Choose at least one employee.");

  const admin = createAdminClient();
  const { data: course, error: courseError } = await admin
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (courseError) fail(HR_PATH, courseError.message);
  if (!course) fail(HR_PATH, "Course not found.");

  const { error } = await admin.from("course_enrolments").upsert(
    employeeIds.map((employeeId) => ({
      organization_id: organizationId,
      course_id: courseId,
      employee_id: employeeId,
    })),
    { onConflict: "course_id,employee_id", ignoreDuplicates: true },
  );
  if (error) fail(HR_PATH, error.message);

  done(HR_PATH);
}

export async function completeLesson(formData: FormData): Promise<void> {
  const { organizationId, employeeId } = await requireEmployeeContext();
  const lessonId = textField(formData, "lessonId");
  if (!lessonId) fail(EMPLOYEE_PATH, "Lesson is required.");

  const admin = createAdminClient();
  const { data: lesson, error: lessonError } = await admin
    .from("course_lessons")
    .select("id, course_id")
    .eq("id", lessonId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (lessonError) fail(EMPLOYEE_PATH, lessonError.message);
  if (!lesson) fail(EMPLOYEE_PATH, "Lesson not found.");

  const { data: enrolment, error: enrolmentError } = await admin
    .from("course_enrolments")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("course_id", lesson.course_id)
    .eq("employee_id", employeeId)
    .maybeSingle();
  if (enrolmentError) fail(EMPLOYEE_PATH, enrolmentError.message);
  if (!enrolment) fail(EMPLOYEE_PATH, "You are not enrolled in this course.");

  const { error } = await admin.from("lesson_completions").upsert(
    {
      organization_id: organizationId,
      lesson_id: lessonId,
      employee_id: employeeId,
    },
    { onConflict: "lesson_id,employee_id", ignoreDuplicates: true },
  );
  if (error) fail(EMPLOYEE_PATH, error.message);

  done(EMPLOYEE_PATH);
}
