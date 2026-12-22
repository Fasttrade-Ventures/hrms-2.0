"use server";

import { revalidatePath } from "next/cache";

import {
  assignBenefitEnrollment,
  createBenefitPlan,
  createEmployeeBenefit,
  deleteEmployeeBenefit,
  endBenefitEnrollment,
  setBenefitPlanActive,
  setEmployeeBenefitActive,
  updateBenefitPlan,
  updateEmployeeBenefit,
  type BenefitPerkInput,
  type BenefitPlanInput,
} from "@/lib/benefits/service";

export type BenefitActionState = {
  error?: string;
  ok?: boolean;
  planId?: string;
};

function isRedirectError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const digest = (error as { digest?: string }).digest;
  return error.message === "NEXT_REDIRECT" || digest?.startsWith("NEXT_REDIRECT") === true;
}

function failure(error: unknown, fallback: string): BenefitActionState {
  if (isRedirectError(error)) throw error;
  return { error: error instanceof Error ? error.message : fallback };
}

function refresh() {
  revalidatePath("/hr/benefits");
  revalidatePath("/employee/benefits");
}

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function perkInput(formData: FormData): BenefitPerkInput {
  return {
    title: text(formData, "title"),
    description: text(formData, "description"),
    discountText: text(formData, "discountText"),
    url: text(formData, "url"),
    category: text(formData, "category"),
    promoCode: text(formData, "promoCode"),
    active: formData.get("active") === "true",
  };
}

function planInput(formData: FormData): BenefitPlanInput {
  return {
    name: text(formData, "name"),
    category: text(formData, "category"),
    provider: text(formData, "provider"),
    policyNumber: text(formData, "policyNumber"),
    annualLimit: text(formData, "annualLimit"),
    employerMonthly: text(formData, "employerMonthly"),
    employeeMonthly: text(formData, "employeeMonthly"),
    coverageSummary: text(formData, "coverageSummary"),
    active: formData.get("active") === "true",
  };
}

// ---------- Company perks ----------

export async function savePerkAction(
  _prev: BenefitActionState,
  formData: FormData,
): Promise<BenefitActionState> {
  try {
    const id = text(formData, "id");
    if (id) {
      await updateEmployeeBenefit(id, perkInput(formData));
    } else {
      await createEmployeeBenefit(perkInput(formData));
    }
    refresh();
    return { ok: true };
  } catch (error) {
    return failure(error, "Failed to save the perk.");
  }
}

export async function setBenefitActiveAction(formData: FormData): Promise<void> {
  await setEmployeeBenefitActive(text(formData, "id"), formData.get("active") === "true");
  refresh();
}

export async function deleteBenefitAction(formData: FormData): Promise<void> {
  await deleteEmployeeBenefit(text(formData, "id"));
  refresh();
}

// ---------- Benefit plans ----------

export async function savePlanAction(
  _prev: BenefitActionState,
  formData: FormData,
): Promise<BenefitActionState> {
  try {
    const id = text(formData, "id");
    if (id) {
      await updateBenefitPlan(id, planInput(formData));
      refresh();
      return { ok: true, planId: id };
    }
    const planId = await createBenefitPlan(planInput(formData));
    refresh();
    return { ok: true, planId };
  } catch (error) {
    return failure(error, "Failed to save the plan.");
  }
}

export async function setBenefitPlanActiveAction(formData: FormData): Promise<void> {
  await setBenefitPlanActive(text(formData, "id"), formData.get("active") === "true");
  refresh();
}

// ---------- Enrollments ----------

export async function assignEnrollmentAction(
  _prev: BenefitActionState,
  formData: FormData,
): Promise<BenefitActionState> {
  try {
    await assignBenefitEnrollment({
      planId: text(formData, "planId"),
      employeeId: text(formData, "employeeId"),
      memberNumber: text(formData, "memberNumber"),
      dependents: text(formData, "dependents"),
      effectiveDate: text(formData, "effectiveDate"),
      notes: text(formData, "notes"),
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return failure(error, "Failed to assign the employee.");
  }
}

export async function endEnrollmentAction(
  _prev: BenefitActionState,
  formData: FormData,
): Promise<BenefitActionState> {
  try {
    await endBenefitEnrollment(text(formData, "id"), text(formData, "endDate"));
    refresh();
    return { ok: true };
  } catch (error) {
    return failure(error, "Failed to end the enrollment.");
  }
}
