"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  addCandidateSchema,
  createOfferSchema,
  createRequisitionSchema,
  moveStageSchema,
  sendAgreementSchema,
  setOfferStatusSchema,
  setRequisitionStatusSchema,
  updateAgreementBodySchema,
  updateDraftOfferSchema,
  updateRequisitionSchema,
} from "@hrms/validation";

import { requireRoleOrPermission } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import { addCandidateToRequisition } from "@/lib/recruitment/applications";
import {
  resendAgreementEmail,
  sendAgreementEmail,
  updateAgreementBody,
} from "@/lib/recruitment/offer-candidate";
import {
  confirmHire,
  createOfferForApplication,
  declineOffer,
  markOfferSent,
  moveApplicationStage,
  resendOfferEmail,
  updateDraftOffer,
  withdrawOffer,
} from "@/lib/recruitment/offers";
import {
  createRequisition,
  setRequisitionStatus,
  updateRequisition,
} from "@/lib/recruitment/requisitions";
import { currencyOrDefault } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrganizationId } from "@/lib/auth/organization-context";

export type RecruitmentActionState = {
  error?: string;
  success?: string;
  /** Non-fatal problem (e.g. email soft-fail). Status change still succeeded. */
  warning?: string;
  /** Local-only link when email isn't configured. */
  devLink?: string;
};


function readableError(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues?: Array<{ message?: string }> }).issues;
    const message = issues?.[0]?.message;
    if (message) return message;
  }
  return error instanceof Error ? error.message : fallback;
}

function requisitionFormInput(formData: FormData) {
  return {
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    headcount: formData.get("headcount") || 1,
    departmentId: formData.get("departmentId") || null,
    branchId: formData.get("branchId") || null,
    employmentType: formData.get("employmentType") || null,
    published: formData.get("published") === "true",
    salaryMin: formData.get("salaryMin"),
    salaryMax: formData.get("salaryMax"),
  };
}

function revalidateCandidatePaths(requisitionId: string, applicationId: string): void {
  revalidatePath(`/hr/recruitment/${requisitionId}`);
  revalidatePath(`/hr/recruitment/${requisitionId}/candidates/${applicationId}`);
}

async function getOrganizationOfferContext(): Promise<{ organizationName: string; currencyCode: string }> {
  const admin = createAdminClient();
  const organizationId = await requireOrganizationId();
  const { data } = await admin
    .from("organizations")
    .select("name, currency")
    .eq("id", organizationId)
    .maybeSingle();
  return {
    organizationName: data?.name ?? "Organization",
    currencyCode: currencyOrDefault(data?.currency),
  };
}

export async function createRequisitionAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = createRequisitionSchema.parse(requisitionFormInput(formData));

    const { requisitionId } = await createRequisition(parsed, session.user.id);
    revalidatePath("/hr/recruitment");
    redirect(`/hr/recruitment/${requisitionId}`);
  } catch (error) {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
    return { error: readableError(error, "Failed to create requisition.") };
  }
}

export async function updateRequisitionAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = updateRequisitionSchema.parse({
      ...requisitionFormInput(formData),
      requisitionId: formData.get("requisitionId"),
    });

    await updateRequisition(parsed, session.user.id);
    revalidatePath("/hr/recruitment");
    revalidatePath(`/hr/recruitment/${parsed.requisitionId}`);
    return { success: "Requisition updated." };
  } catch (error) {
    return { error: readableError(error, "Failed to update requisition.") };
  }
}

export async function setRequisitionStatusAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = setRequisitionStatusSchema.parse({
      requisitionId: formData.get("requisitionId"),
      status: formData.get("status"),
    });

    await setRequisitionStatus(parsed.requisitionId, parsed.status, session.user.id);
    revalidatePath("/hr/recruitment");
    revalidatePath(`/hr/recruitment/${parsed.requisitionId}`);
    return { success: "Requisition status updated." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to update requisition status." };
  }
}

export async function addCandidateAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = addCandidateSchema.parse({
      requisitionId: formData.get("requisitionId"),
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      phone: formData.get("phone") || null,
      source: formData.get("source") || null,
    });

    await addCandidateToRequisition(parsed);
    revalidatePath(`/hr/recruitment/${parsed.requisitionId}`);
    return { success: "Candidate added." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to add candidate." };
  }
}

export async function moveStageAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = moveStageSchema.parse({
      applicationId: formData.get("applicationId"),
      toStage: formData.get("toStage"),
      notes: formData.get("notes") || undefined,
    });

    await moveApplicationStage({
      applicationId: parsed.applicationId,
      toStage: parsed.toStage,
      actorUserId: session.user.id,
      notes: parsed.notes,
    });

    const requisitionId = String(formData.get("requisitionId") ?? "");
    if (requisitionId) {
      revalidateCandidatePaths(requisitionId, parsed.applicationId);
    }
    return { success: "Stage updated." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to move stage." };
  }
}

export async function createOfferAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = createOfferSchema.parse({
      applicationId: formData.get("applicationId"),
      jobTitle: formData.get("jobTitle"),
      basicSalary: formData.get("basicSalary"),
      startDate: formData.get("startDate"),
      templateId: formData.get("templateId"),
      letterBody: formData.get("letterBody"),
    });

    const { organizationName, currencyCode } = await getOrganizationOfferContext();
    await createOfferForApplication({
      ...parsed,
      organizationName,
      currencyCode,
      actorUserId: session.user.id,
    });

    const requisitionId = String(formData.get("requisitionId") ?? "");
    if (requisitionId) revalidateCandidatePaths(requisitionId, parsed.applicationId);
    return { success: "Offer created." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to create offer." };
  }
}

export async function setOfferStatusAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = setOfferStatusSchema.parse({
      offerId: formData.get("offerId"),
      status: formData.get("status"),
    });

    let emailResult: Awaited<ReturnType<typeof markOfferSent>> | null = null;
    if (parsed.status === "sent") {
      emailResult = await markOfferSent(parsed.offerId, session.user.id);
    } else if (parsed.status === "declined") {
      await declineOffer(parsed.offerId, session.user.id);
    } else {
      await withdrawOffer(parsed.offerId, session.user.id);
    }

    const requisitionId = String(formData.get("requisitionId") ?? "");
    const applicationId = String(formData.get("applicationId") ?? "");
    if (requisitionId && applicationId) {
      revalidateCandidatePaths(requisitionId, applicationId);
    }

    if (emailResult) {
      return emailResult.emailSent
        ? { success: "Offer marked as sent and emailed to the candidate." }
        : {
            success: "Offer marked as sent.",
            warning: `Email not sent. ${emailResult.warning ?? ""} Use “Resend offer email” to retry.`.trim(),
            devLink: emailResult.devLink,
          };
    }

    const messages: Record<"declined" | "withdrawn", string> = {
      declined: "Offer declined.",
      withdrawn: "Offer withdrawn.",
    };
    return { success: messages[parsed.status as "declined" | "withdrawn"] };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to update offer." };
  }
}

export async function updateDraftOfferAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = updateDraftOfferSchema.parse({
      offerId: formData.get("offerId"),
      applicationId: formData.get("applicationId"),
      jobTitle: formData.get("jobTitle"),
      basicSalary: formData.get("basicSalary"),
      startDate: formData.get("startDate"),
      templateId: formData.get("templateId"),
      letterBody: formData.get("letterBody"),
    });

    const { organizationName, currencyCode } = await getOrganizationOfferContext();
    await updateDraftOffer({
      offerId: parsed.offerId,
      jobTitle: parsed.jobTitle,
      basicSalary: parsed.basicSalary,
      startDate: parsed.startDate,
      templateId: parsed.templateId,
      letterBody: parsed.letterBody,
      organizationName,
      currencyCode,
      actorUserId: session.user.id,
    });

    const requisitionId = String(formData.get("requisitionId") ?? "");
    if (requisitionId) revalidateCandidatePaths(requisitionId, parsed.applicationId);
    return { success: "Draft offer updated and PDF regenerated." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to update offer." };
  }
}

export async function resendOfferEmailAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const offerId = String(formData.get("offerId") ?? "");
    if (!offerId) return { error: "Offer ID is required." };

    const result = await resendOfferEmail(offerId);
    const requisitionId = String(formData.get("requisitionId") ?? "");
    const applicationId = String(formData.get("applicationId") ?? "");
    if (requisitionId && applicationId) revalidateCandidatePaths(requisitionId, applicationId);

    return result.emailSent
      ? { success: "Offer email sent again with a fresh link." }
      : { error: result.warning ?? "Email could not be sent.", devLink: result.devLink };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to resend offer email." };
  }
}

export async function updateAgreementBodyAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = updateAgreementBodySchema.parse({
      offerId: formData.get("offerId"),
      applicationId: formData.get("applicationId"),
      agreementBody: formData.get("agreementBody"),
    });
    await updateAgreementBody(parsed.offerId, parsed.agreementBody);
    const requisitionId = String(formData.get("requisitionId") ?? "");
    if (requisitionId) revalidateCandidatePaths(requisitionId, parsed.applicationId);
    return { success: "Agreement draft saved. Send it when ready." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to save agreement." };
  }
}

export async function sendAgreementEmailAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const parsed = sendAgreementSchema.parse({
      offerId: formData.get("offerId"),
      applicationId: formData.get("applicationId"),
    });

    const result = await sendAgreementEmail(parsed.offerId, session.user.id);
    const requisitionId = String(formData.get("requisitionId") ?? "");
    if (requisitionId) revalidateCandidatePaths(requisitionId, parsed.applicationId);

    return result.emailSent
      ? { success: "Agreement emailed to the candidate with an upload link." }
      : { error: result.warning ?? "Email could not be sent.", devLink: result.devLink };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to send agreement." };
  }
}

export async function resendAgreementEmailAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const offerId = String(formData.get("offerId") ?? "");
    if (!offerId) return { error: "Offer ID is required." };

    const result = await resendAgreementEmail(offerId, session.user.id);
    const requisitionId = String(formData.get("requisitionId") ?? "");
    const applicationId = String(formData.get("applicationId") ?? "");
    if (requisitionId && applicationId) revalidateCandidatePaths(requisitionId, applicationId);

    return result.emailSent
      ? { success: "Agreement emailed to the candidate with a fresh upload link." }
      : { error: result.warning ?? "Email could not be sent.", devLink: result.devLink };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to send agreement." };
  }
}

export async function confirmHireAction(
  _prev: RecruitmentActionState,
  formData: FormData,
): Promise<RecruitmentActionState> {
  try {
    await requireModule("recruitment");
    const session = await requireRoleOrPermission(["hr_administrator", "organization_owner"], ["recruiter"]);
    const offerId = String(formData.get("offerId") ?? "");
    if (!offerId) return { error: "Offer ID is required." };

    const { employeeId, checklistStarted, checklistMessage } = await confirmHire(offerId, session.user.id);
    const requisitionId = String(formData.get("requisitionId") ?? "");
    const applicationId = String(formData.get("applicationId") ?? "");
    const roles = session.membership.roles;
    const canEditEmployees =
      roles.includes("hr_administrator") || roles.includes("organization_owner");

    if (canEditEmployees) {
      redirect(`/hr/employees/${employeeId}/edit?hired=1&checklist=${checklistStarted ? "1" : "0"}`);
    }

    if (requisitionId && applicationId) revalidateCandidatePaths(requisitionId, applicationId);

    return {
      success: checklistStarted
        ? "Hire completed. Draft employee created and onboarding checklist started. Ask HR to complete profile and send activation."
        : `Hire completed. Draft employee created. ${checklistMessage ?? "Add an onboarding checklist template, then ask HR to send activation."}`,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
    return { error: error instanceof Error ? error.message : "Failed to confirm hire." };
  }
}
