"use server";

import { submitSignedAgreement } from "@/lib/recruitment/offer-candidate";
import { readSignaturePng } from "@/lib/signature/png";

export type OfferSignState = { status: "idle" } | { status: "uploaded" } | { status: "error"; error: string };

function presentFile(value: FormDataEntryValue | null): File | null {
  return value instanceof File && value.size > 0 ? value : null;
}

/** Public (token) action: upload a signed file or store a drawn signature PNG. */
export async function uploadSignedAgreementAction(
  _prev: OfferSignState,
  formData: FormData,
): Promise<OfferSignState> {
  const token = String(formData.get("token") ?? "");
  const uploaded = presentFile(formData.get("file"));
  const drawn = presentFile(formData.get("signature"));
  try {
    if (!uploaded && !drawn) {
      return { status: "error", error: "Draw a signature or upload the signed agreement." };
    }

    if (!uploaded && drawn) {
      const { record, file } = await readSignaturePng(drawn, String(formData.get("signerName") ?? ""));
      await submitSignedAgreement(token, file, record);
      return { status: "uploaded" };
    }

    await submitSignedAgreement(token, uploaded!);
    return { status: "uploaded" };
  } catch (error) {
    return {
      status: "error",
      error: error instanceof Error ? error.message : "Upload failed. Please try again.",
    };
  }
}
