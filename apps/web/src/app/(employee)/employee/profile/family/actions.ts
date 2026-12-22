"use server";

import { revalidatePath } from "next/cache";

import {
  deleteDependent,
  deleteEmergencyContact,
  saveDependent,
  saveEmergencyContact,
} from "@/lib/employees/family";

export type FamilyActionState = {
  error?: string;
  ok?: boolean;
};

function isRedirectError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const digest = (error as { digest?: string }).digest;
  return error.message === "NEXT_REDIRECT" || digest?.startsWith("NEXT_REDIRECT") === true;
}

function failure(error: unknown, fallback: string): FamilyActionState {
  if (isRedirectError(error)) throw error;
  return { error: error instanceof Error ? error.message : fallback };
}

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function refresh() {
  revalidatePath("/employee/profile/family");
  revalidatePath("/employee/profile");
}

export async function saveContactAction(
  _prev: FamilyActionState,
  formData: FormData,
): Promise<FamilyActionState> {
  try {
    const id = text(formData, "id") || null;
    await saveEmergencyContact(id, {
      name: text(formData, "name"),
      relationship: text(formData, "relationship"),
      phone: text(formData, "phone"),
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return failure(error, "Failed to save the contact.");
  }
}

export async function deleteContactAction(formData: FormData): Promise<void> {
  await deleteEmergencyContact(text(formData, "id"));
  refresh();
}

export async function saveDependentAction(
  _prev: FamilyActionState,
  formData: FormData,
): Promise<FamilyActionState> {
  try {
    const id = text(formData, "id") || null;
    await saveDependent(id, {
      type: text(formData, "type"),
      name: text(formData, "name"),
      ic: text(formData, "ic"),
      dateOfBirth: text(formData, "dateOfBirth"),
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return failure(error, "Failed to save the dependent.");
  }
}

export async function deleteDependentAction(formData: FormData): Promise<void> {
  await deleteDependent(text(formData, "id"));
  refresh();
}
