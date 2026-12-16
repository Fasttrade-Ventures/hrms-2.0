"use server";

import { submitStarterPack } from "@/lib/recruitment/offer-candidate";

export type OfferStartState =
  { status: "idle" } | { status: "saved" } | { status: "error"; error: string };

function checkboxValue(formData: FormData, name: string): boolean {
  const value = formData.get(name);
  return value === "on" || value === "true";
}

/** Public (token) action: save tax, super, and bank details. Does not create an employee login. */
export async function submitStarterPackAction(
  _prev: OfferStartState,
  formData: FormData,
): Promise<OfferStartState> {
  const token = String(formData.get("token") ?? "");
  try {
    await submitStarterPack(token, {
      employmentBasis: String(formData.get("employmentBasis") ?? ""),
      taxNumber: String(formData.get("taxNumber") ?? "").replace(/\D/g, ""),
      bsb: String(formData.get("bsb") ?? "").replace(/\D/g, ""),
      bankAccountNumber: String(formData.get("bankAccountNumber") ?? "").trim(),
      superFundName: String(formData.get("superFundName") ?? "").trim(),
      superUsi: String(formData.get("superUsi") ?? "").trim(),
      superMemberNumber: String(formData.get("superMemberNumber") ?? "").trim(),
      taxFreeThreshold: checkboxValue(formData, "taxFreeThreshold"),
      studyLoan: checkboxValue(formData, "studyLoan"),
    });
    return { status: "saved" };
  } catch (error) {
    return {
      status: "error",
      error:
        error instanceof Error ? error.message : "Could not save those details. Please try again.",
    };
  }
}
