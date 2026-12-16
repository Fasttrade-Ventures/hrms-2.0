"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { submitSelfAppraisal } from "@/lib/employee/performance";
import { requireModule } from "@/lib/entitlements";
import { saveMyCheckIn } from "@/lib/performance/check-ins";

export async function submitSelfAppraisalAction(
  appraisalId: string,
  formData: FormData,
): Promise<void> {
  await requireModule("performance");
  await submitSelfAppraisal(appraisalId, formData);
  revalidatePath("/employee/performance");
  revalidatePath(`/employee/performance/${appraisalId}`);
  redirect(`/employee/performance/${appraisalId}?submitted=1`);
}

export async function saveMyCheckInAction(formData: FormData): Promise<void> {
  await requireModule("performance");
  try {
    await saveMyCheckIn(String(formData.get("body") ?? ""));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the check-in.";
    redirect(`/employee/performance?checkInError=${encodeURIComponent(message)}`);
  }
  revalidatePath("/employee/performance");
  revalidatePath("/manager/team-performance");
  redirect("/employee/performance?checkInSaved=1");
}
