export function courseProgress(input: { lessonCount: number; completedCount: number }): {
  complete: boolean;
  percent: number;
} {
  if (input.lessonCount < 1) {
    throw new Error("A course needs at least one lesson.");
  }
  if (input.completedCount < 0 || input.completedCount > input.lessonCount) {
    throw new Error("Completed lessons cannot exceed the course.");
  }

  return {
    complete: input.completedCount === input.lessonCount,
    percent: Math.round((input.completedCount / input.lessonCount) * 100),
  };
}
