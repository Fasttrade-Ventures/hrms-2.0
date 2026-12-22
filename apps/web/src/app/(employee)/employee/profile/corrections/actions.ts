"use server";

import { revalidatePath } from "next/cache";

import { submitCorrection, withdrawCorrection } from "@/lib/employees/profile-changes";

export type CorrectionActionState = {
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

function refresh() {
  revalidatePath("/employee/profile/corrections");
  revalidatePath("/hr/profile-requests");
}

export async function submitCorrectionAction(
  _prev: CorrectionActionState,
  formData: FormData,
): Promise<CorrectionActionState> {
  try {
    await submitCorrection({
      type: text(formData, "type"),
      requestedValue: text(formData, "requestedValue"),
      note: text(formData, "note"),
    });
    refresh();
    return { ok: true };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    return { error: error instanceof Error ? error.message : "Failed to send the request." };
  }
}

export async function withdrawCorrectionAction(formData: FormData): Promise<void> {
  await withdrawCorrection(text(formData, "id"));
  refresh();
}
