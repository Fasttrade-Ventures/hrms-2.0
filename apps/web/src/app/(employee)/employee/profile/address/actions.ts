"use server";

import { revalidatePath } from "next/cache";

import { updateOwnContactDetails } from "@/lib/employees/update-own-contact";

type ContactActionState = {
  error?: string;
  success?: string;
};

function isRedirectError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const digest = (error as { digest?: string }).digest;
  return error.message === "NEXT_REDIRECT" || digest?.startsWith("NEXT_REDIRECT") === true;
}

export async function updateOwnContactAction(
  _prev: ContactActionState,
  formData: FormData,
): Promise<ContactActionState> {
  try {
    await updateOwnContactDetails(formData);
    revalidatePath("/employee/profile/address");
    revalidatePath("/employee/profile");
    return { success: "Contact details saved." };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    return {
      error: error instanceof Error ? error.message : "Failed to save contact details.",
    };
  }
}
