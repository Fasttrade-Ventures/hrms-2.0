"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { sendLetterForSignatureSchema } from "@hrms/validation";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { hasModule } from "@/lib/entitlements";
import {
  resendLetterSignature,
  sendLetterForSignature,
  setTemplateRequiresSignature,
  withdrawLetterSignature,
} from "@/lib/letters/signature-requests";
import { letterSignFormatError } from "@/lib/letters/signature-state";

export type SignatureActionState = { error?: string; success?: string };

const LETTER_ROLES = ["hr_administrator", "organization_owner"] as const;
const E_SIGNATURE_NOT_IN_PLAN =
  "E-signature for letters is included in the Professional plan.";

function isRedirect(error: unknown): boolean {
  return error instanceof Error && error.message === "NEXT_REDIRECT";
}

export async function sendLetterForSignatureAction(
  _prev: SignatureActionState,
  formData: FormData,
): Promise<SignatureActionState> {
  let requestId: string;
  let emailWarning: string | undefined;
  try {
    const session = await requireRole(...LETTER_ROLES);
    if (!(await hasModule("letter_signatures"))) return { error: E_SIGNATURE_NOT_IN_PLAN };
    const organizationId = await requireOrganizationId();
    const input = sendLetterForSignatureSchema.parse({
      templateId: formData.get("templateId"),
      employeeId: formData.get("employeeId"),
      details: formData.get("details") ?? "",
    });
    const result = await sendLetterForSignature({
      organizationId,
      actorUserId: session.user.id,
      ...input,
    });
    requestId = result.requestId;
    emailWarning = result.emailSent ? undefined : result.warning;
    revalidatePath("/hr/letters/signatures");
  } catch (error) {
    if (isRedirect(error)) throw error;
    return { error: letterSignFormatError(error, "Could not send the letter.") };
  }

  const query = emailWarning ? `?email=${encodeURIComponent(emailWarning)}` : "";
  redirect(`/hr/letters/signatures/${requestId}${query}`);
}

export async function resendLetterSignatureAction(
  _prev: SignatureActionState,
  formData: FormData,
): Promise<SignatureActionState> {
  try {
    const session = await requireRole(...LETTER_ROLES);
    const result = await resendLetterSignature({
      organizationId: await requireOrganizationId(),
      actorUserId: session.user.id,
      requestId: String(formData.get("requestId") ?? ""),
    });
    revalidatePath("/hr/letters/signatures");
    revalidatePath(`/hr/letters/signatures/${String(formData.get("requestId") ?? "")}`);
    return result.emailSent
      ? { success: "Sent again. The earlier email link no longer works." }
      : { error: result.warning ?? "Could not send the email." };
  } catch (error) {
    return { error: letterSignFormatError(error, "Could not send the letter again.") };
  }
}

export async function withdrawLetterSignatureAction(
  _prev: SignatureActionState,
  formData: FormData,
): Promise<SignatureActionState> {
  try {
    const session = await requireRole(...LETTER_ROLES);
    const requestId = String(formData.get("requestId") ?? "");
    await withdrawLetterSignature({
      organizationId: await requireOrganizationId(),
      actorUserId: session.user.id,
      requestId,
    });
    revalidatePath("/hr/letters/signatures");
    revalidatePath(`/hr/letters/signatures/${requestId}`);
    return { success: "Request withdrawn. The employee can no longer sign it." };
  } catch (error) {
    return { error: letterSignFormatError(error, "Could not withdraw the request.") };
  }
}

export async function setLetterRequiresSignatureAction(
  _prev: SignatureActionState,
  formData: FormData,
): Promise<SignatureActionState> {
  try {
    await requireRole(...LETTER_ROLES);
    const requiresSignature = formData.get("requiresSignature") === "true";
    if (requiresSignature && !(await hasModule("letter_signatures"))) {
      return { error: E_SIGNATURE_NOT_IN_PLAN };
    }
    await setTemplateRequiresSignature({
      organizationId: await requireOrganizationId(),
      templateId: String(formData.get("templateId") ?? ""),
      requiresSignature,
    });
    revalidatePath("/hr/letters/signatures");
    revalidatePath("/hr/letters");
    return {
      success: requiresSignature
        ? "E-signature is on for this letter."
        : "E-signature is off for this letter.",
    };
  } catch (error) {
    return { error: letterSignFormatError(error, "Could not save the setting.") };
  }
}
