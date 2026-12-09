"use server";

import { validateFormSubmission } from "@hrms/domain";
import { revalidatePath } from "next/cache";

import { submitSourceRecordForApproval } from "@/lib/approvals/service";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { createClient } from "@/lib/supabase/server";

export type EmployeeFormActionState = {
  error?: string;
  success?: string;
};

export async function submitCustomForm(
  _prev: EmployeeFormActionState,
  formData: FormData,
): Promise<EmployeeFormActionState> {
  const formId = String(formData.get("formId") ?? "").trim();
  if (!formId) return { error: "Choose a form." };

  try {
    const { session, employeeId, organizationId } = await requireEmployeeContext();
    const supabase = await createClient();

    const { data: form, error: formError } = await supabase
      .from("form_definitions")
      .select("id, name, form_fields(key, label, field_type, required, sort_order)")
      .eq("organization_id", organizationId)
      .eq("id", formId)
      .maybeSingle();

    if (formError) return { error: formError.message };
    if (!form) return { error: "Choose a form." };

    const fields = ((form.form_fields ?? []) as Array<{
      key: string;
      label: string;
      field_type: "text" | "number" | "date" | "boolean";
      required: boolean;
      sort_order: number;
    }>)
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((field) => ({
        key: field.key,
        label: field.label,
        fieldType: field.field_type,
        required: field.required,
      }));

    if (fields.length === 0) return { error: "This form has no fields." };

    const rawValues: Record<string, string> = {};
    for (const field of fields) {
      const raw = formData.get(`answer.${field.key}`);
      rawValues[field.key] = typeof raw === "string" ? raw : "";
    }

    const validated = validateFormSubmission(fields, rawValues);
    if (!validated.ok) return { error: validated.error };

    const { data: submission, error: insertError } = await supabase
      .from("form_submissions")
      .insert({
        organization_id: organizationId,
        form_id: form.id,
        employee_id: employeeId,
        values: validated.values,
        status: "draft",
      })
      .select("id")
      .single();

    if (insertError || !submission) {
      return { error: insertError?.message ?? "Could not save the submission." };
    }

    const payload: Record<string, unknown> = { ...validated.values };
    if (typeof payload.formName !== "string") payload.formName = form.name;

    try {
      await submitSourceRecordForApproval({
        organizationId,
        requesterEmployeeId: employeeId,
        requestType: "custom_form",
        sourceTable: "form_submissions",
        sourceId: submission.id,
        payload,
        actorUserId: session.user.id,
      });
    } catch (error) {
      const { data: row } = await supabase
        .from("form_submissions")
        .select("approval_request_id")
        .eq("id", submission.id)
        .eq("organization_id", organizationId)
        .maybeSingle();
      if (!row?.approval_request_id) {
        await supabase
          .from("form_submissions")
          .delete()
          .eq("id", submission.id)
          .eq("organization_id", organizationId);
      }
      throw error;
    }

    revalidatePath("/employee/forms");
    revalidatePath("/employee/dashboard");
    revalidatePath("/manager/approvals");
    return { success: "Submitted for approval." };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "NEXT_REDIRECT" ||
        (error as { digest?: string }).digest?.startsWith("NEXT_REDIRECT"))
    ) {
      throw error;
    }
    return { error: error instanceof Error ? error.message : "Could not submit the form." };
  }
}
