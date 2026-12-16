"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createEmployeeBenefit, setEmployeeBenefitActive } from "@/lib/benefits/service";

export type BenefitActionState = {
  error?: string;
};

function isRedirectError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const digest = (error as { digest?: string }).digest;
  return error.message === "NEXT_REDIRECT" || digest?.startsWith("NEXT_REDIRECT") === true;
}

export async function createBenefitAction(
  _prev: BenefitActionState,
  formData: FormData,
): Promise<BenefitActionState> {
  try {
    await createEmployeeBenefit({
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      discountText: String(formData.get("discountText") ?? ""),
      url: String(formData.get("url") ?? ""),
      active: formData.get("active") === "true",
    });
    revalidatePath("/hr/benefits");
    revalidatePath("/employee/benefits");
    redirect("/hr/benefits");
  } catch (error) {
    if (isRedirectError(error)) throw error;
    return { error: error instanceof Error ? error.message : "Failed to save the benefit." };
  }
}

export async function setBenefitActiveAction(formData: FormData): Promise<void> {
  await setEmployeeBenefitActive(
    String(formData.get("id") ?? ""),
    formData.get("active") === "true",
  );
  revalidatePath("/hr/benefits");
  revalidatePath("/employee/benefits");
}
