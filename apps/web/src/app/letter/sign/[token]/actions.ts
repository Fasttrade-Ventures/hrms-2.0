"use server";

import { signLetterSchema } from "@hrms/validation";

import { loadLetterRequestByToken, signLetterRequest } from "@/lib/letters/signature-requests";
import { letterSignFormatError, type LetterSignState } from "@/lib/letters/signature-state";

const INVALID_LINK =
  "This link is no longer valid. Sign from your employee portal, or ask HR to send it again.";

function presentFile(value: FormDataEntryValue | null): File | null {
  return value instanceof File && value.size > 0 ? value : null;
}

/** Public (emailed link) action. The token is the only credential, so it is checked on every submit. */
export async function signLetterFromLinkAction(
  _prev: LetterSignState,
  formData: FormData,
): Promise<LetterSignState> {
  try {
    const check = await loadLetterRequestByToken(String(formData.get("token") ?? ""));
    if (!check.ok) return { status: "error", error: INVALID_LINK };

    const input = signLetterSchema.parse({
      signerName: formData.get("signerName"),
      consent: formData.get("consent") === "on" ? true : false,
    });
    const signature = presentFile(formData.get("signature"));
    if (!signature) return { status: "error", error: "Draw your signature to sign." };

    const result = await signLetterRequest({
      row: check.row,
      employeeName: check.row.employee?.full_name ?? "Employee",
      signerName: input.signerName,
      signature,
      channel: "link",
      actorUserId: null,
    });
    return { status: "signed", signedAt: result.signedAt };
  } catch (error) {
    return {
      status: "error",
      error: letterSignFormatError(error, "Signing failed. Please try again."),
    };
  }
}
