"use server";

import { completeLesson } from "@/lib/learning/service";

export async function completeLessonAction(formData: FormData): Promise<void> {
  await completeLesson(formData);
}
