"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireModule } from "@/lib/entitlements";
import { submitManagerReview } from "@/lib/manager/performance";
import { saveDirectReportCheckIn } from "@/lib/performance/check-ins";
import { requireRole } from "@/lib/auth/session";

export async function submitManagerReviewAction(
  appraisalId: string,
  formData: FormData,
): Promise<void> {
  await requireRole("manager");
  await requireModule("performance");
  await submitManagerReview(appraisalId, formData);
  revalidatePath("/manager/team-performance");
  revalidatePath(`/manager/team-performance/${appraisalId}`);
  redirect(`/manager/team-performance/${appraisalId}?submitted=1`);
}

export async function saveDirectReportCheckInAction(formData: FormData): Promise<void> {
  await requireRole("manager");
  await requireModule("performance");
  try {
    await saveDirectReportCheckIn(
      String(formData.get("employeeId") ?? ""),
      String(formData.get("body") ?? ""),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the check-in.";
    redirect(`/manager/team-performance?checkInError=${encodeURIComponent(message)}`);
  }
  revalidatePath("/manager/team-performance");
  revalidatePath("/employee/performance");
  redirect("/manager/team-performance?checkInSaved=1");
}
