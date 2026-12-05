"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { parseFormFieldDrafts } from "@/lib/forms/draft";
import { createAdminClient } from "@/lib/supabase/admin";

export type FormActionState = {
  error?: string;
};

export async function saveCustomFormAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  await requireRole("hr_administrator", "organization_owner");
  const organizationId = await requireOrganizationId();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Form name is required." };
  if (name.length > 120) return { error: "Form name must be 120 characters or fewer." };

  let parsed: unknown;
  try {
    parsed = JSON.parse(String(formData.get("fieldsJson") ?? ""));
  } catch {
    return { error: "Add at least one field." };
  }

  const fields = parseFormFieldDrafts(parsed);
  if (!fields.ok) return { error: fields.error };

  const admin = createAdminClient();
  const { data: form, error } = await admin
    .from("form_definitions")
    .insert({ organization_id: organizationId, name })
    .select("id")
    .single();
  if (error || !form) return { error: error?.message ?? "Could not save the form." };

  const { error: fieldError } = await admin.from("form_fields").insert(
    fields.fields.map((field, index) => ({
      organization_id: organizationId,
      form_id: form.id,
      key: field.key,
      label: field.label,
      field_type: field.fieldType,
      required: field.required,
      sort_order: index,
    })),
  );

  if (fieldError) {
    await admin.from("form_definitions").delete().eq("id", form.id).eq("organization_id", organizationId);
    if (fieldError.code === "23505") return { error: "Field keys must be unique." };
    return { error: fieldError.message };
  }

  revalidatePath("/hr/forms");
  revalidatePath("/employee/forms");
  redirect("/hr/forms");
}
