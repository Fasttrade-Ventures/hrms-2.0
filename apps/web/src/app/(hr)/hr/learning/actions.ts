"use server";

import { addLesson, createCourse, enrolEmployees } from "@/lib/learning/service";

export async function createCourseAction(formData: FormData): Promise<void> {
  await createCourse(formData);
}

export async function addLessonAction(formData: FormData): Promise<void> {
  await addLesson(formData);
}

export async function enrolEmployeesAction(formData: FormData): Promise<void> {
  await enrolEmployees(formData);
}
