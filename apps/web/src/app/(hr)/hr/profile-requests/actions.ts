"use server";

import { revalidatePath } from "next/cache";

import { reviewCorrection } from "@/lib/employees/profile-changes";

export type ReviewActionState = {
  error?: string;
  ok?: boolean;
};

function isRedirectError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const digest = (error as { digest?: string }).digest;
  return error.message === "NEXT_REDIRECT" || digest?.startsWith("NEXT_REDIRECT") === true;
}

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

export async function reviewCorrectionAction(
  _prev: ReviewActionState,
  formData: FormData,
): Promise<ReviewActionState> {
  try {
    await reviewCorrection(text(formData, "id"), {
      decision: text(formData, "decision"),
      reviewNote: text(formData, "reviewNote"),
    });
    revalidatePath("/hr/profile-requests");
    revalidatePath("/employee/profile");
    revalidatePath("/employee/profile/corrections");
    return { ok: true };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    return { error: error instanceof Error ? error.message : "Failed to save the decision." };
  }
}
