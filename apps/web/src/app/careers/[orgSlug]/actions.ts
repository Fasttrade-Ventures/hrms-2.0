"use server";

import { revalidatePath } from "next/cache";

import { publicJobApplicationSchema } from "@hrms/validation";

import { submitPublicApplication } from "@/lib/recruitment/public-jobs";

export type CareersApplyState = {
  error?: string;
  success?: string;
};

function readableError(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues?: Array<{ message?: string }> }).issues;
    const message = issues?.[0]?.message;
    if (message) return message;
  }
  return error instanceof Error ? error.message : fallback;
}

export async function applyForJobAction(
  _prev: CareersApplyState,
  formData: FormData,
): Promise<CareersApplyState> {
  try {
    const phone = String(formData.get("phone") ?? "").trim();
    const parsed = publicJobApplicationSchema.parse({
      orgSlug: formData.get("orgSlug"),
      requisitionId: formData.get("requisitionId"),
      fullName: formData.get("full_name"),
      email: formData.get("email"),
      phone: phone || null,
    });

    await submitPublicApplication(parsed);
    revalidatePath(`/careers/${parsed.orgSlug}`);
    revalidatePath(`/hr/recruitment/${parsed.requisitionId}`);
    return { success: "Application received. The hiring team will be in touch." };
  } catch (error) {
    return { error: readableError(error, "We could not submit your application. Try again.") };
  }
}
