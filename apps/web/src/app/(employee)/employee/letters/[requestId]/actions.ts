"use server";

import { revalidatePath } from "next/cache";

import { signLetterSchema } from "@hrms/validation";

import { requireEmployeeContext } from "@/lib/employee/leave";
import { getLetterRequestForEmployee, signLetterRequest } from "@/lib/letters/signature-requests";
import { letterSignFormatError, type LetterSignState } from "@/lib/letters/signature-state";

function presentFile(value: FormDataEntryValue | null): File | null {
  return value instanceof File && value.size > 0 ? value : null;
}

/** Portal action: the signed-in employee signs their own letter. */
export async function signLetterFromPortalAction(
  _prev: LetterSignState,
  formData: FormData,
): Promise<LetterSignState> {
  try {
    const { session, employeeId, organizationId } = await requireEmployeeContext();
    const requestId = String(formData.get("requestId") ?? "");
    const row = await getLetterRequestForEmployee({ organizationId, employeeId, requestId });
    if (!row) return { status: "error", error: "This letter was not found." };

    const input = signLetterSchema.parse({
      signerName: formData.get("signerName"),
      consent: formData.get("consent") === "on" ? true : false,
    });
    const signature = presentFile(formData.get("signature"));
    if (!signature) return { status: "error", error: "Draw your signature to sign." };

    const result = await signLetterRequest({
      row,
      employeeName: row.employee?.full_name ?? "Employee",
      signerName: input.signerName,
      signature,
      channel: "portal",
      actorUserId: session.user.id,
    });

    revalidatePath("/employee/documents");
    revalidatePath(`/employee/letters/${requestId}`);
    return { status: "signed", signedAt: result.signedAt };
  } catch (error) {
    return {
      status: "error",
      error: letterSignFormatError(error, "Signing failed. Please try again."),
    };
  }
}
