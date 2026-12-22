"use server";

import { validateFormSubmission, type FormAnswer, type FormFieldType } from "@hrms/domain";
import { revalidatePath } from "next/cache";

import { submitSourceRecordForApproval } from "@/lib/approvals/service";
import { logAuditEvent } from "@/lib/audit/log-event";
import { requireOrganizationIdForWrite } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { hasModule } from "@/lib/entitlements";
import { hardDeleteOrganizationFile, uploadOrganizationFile } from "@/lib/files/storage";
import { createAdminClient } from "@/lib/supabase/admin";

import { parseFormDraft } from "./draft";
import {
  answerText,
  FILE_MAX_BYTES,
  FILE_TYPES,
  isId,
  type Answer,
  type FileAnswer,
  type FormResult,
} from "./types";

const HR = ["hr_administrator", "organization_owner"];

const friendly: Record<string, string> = {
  "Form unavailable": "This form is no longer available.",
  "Question unavailable": "A question was changed by someone else. Reload and try again.",
  "Answered questions cannot be removed":
    "People have answered this form, so questions can’t be removed. Close it and duplicate it instead.",
  "Answered questions keep their type":
    "People have answered this form, so answer types can’t change.",
  "Submission unavailable": "This submission is no longer available.",
  "Only pending requests can be withdrawn": "Only pending requests can be withdrawn.",
};

function errorText(error: unknown, fallback: string): string {
  const message =
    error instanceof Error ? error.message : String((error as { message?: string })?.message ?? "");
  const known = Object.keys(friendly).find((key) => message.includes(key));
  return known ? friendly[known]! : fallback;
}

function isRedirect(error: unknown): boolean {
  const digest = (error as { digest?: string } | null)?.digest;
  return (
    error instanceof Error &&
    (error.message === "NEXT_REDIRECT" || Boolean(digest?.startsWith("NEXT_REDIRECT")))
  );
}

async function context(roles: string[]) {
  const session = await requireRole(...roles);
  const org = await requireOrganizationIdForWrite();
  if (org !== session.membership.organizationId) throw new Error("Select your own organisation.");
  return { session, org, admin: createAdminClient() };
}

function refresh() {
  revalidatePath("/employee/forms");
  revalidatePath("/hr/forms");
  revalidatePath("/manager/approvals");
}

const NOT_IN_PLAN = { error: "Custom forms are not included in your plan." };

export async function saveForm(input: unknown): Promise<FormResult> {
  if (!(await hasModule("forms"))) return NOT_IN_PLAN;
  try {
    const { session, org, admin } = await context(HR);
    const requestedId = (input as { id?: unknown } | null)?.id;
    const existingKeys = new Map<string, string>();
    if (requestedId) {
      if (!isId(requestedId)) return { error: "Invalid form." };
      const { data, error } = await admin
        .from("form_fields")
        .select("id, key")
        .eq("organization_id", org)
        .eq("form_id", requestedId);
      if (error) throw error;
      for (const row of data ?? []) existingKeys.set(row.id, row.key);
    }
    const parsed = parseFormDraft(input, existingKeys);
    if (!parsed.ok) return { error: parsed.error };
    const { departmentIds } = parsed.form;
    if (departmentIds.length) {
      const { count } = await admin
        .from("departments")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org)
        .in("id", departmentIds);
      if (count !== departmentIds.length) return { error: "Choose valid departments." };
    }
    const { data, error } = await admin.rpc("form_save", {
      p_org: org,
      p_user: session.user.id,
      p_form: parsed.form,
    });
    if (error) return { error: errorText(error, "Could not save the form. Try again.") };
    refresh();
    return { id: data as string, success: "Form saved." };
  } catch (error) {
    if (isRedirect(error)) throw error;
    return { error: errorText(error, "Could not save the form. Try again.") };
  }
}

export async function setFormStatus(
  formId: string,
  status: "published" | "closed",
): Promise<FormResult> {
  if (!isId(formId) || (status !== "published" && status !== "closed"))
    return { error: "Invalid form." };
  try {
    const { session, org, admin } = await context(HR);
    if (status === "published") {
      const { count } = await admin
        .from("form_fields")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org)
        .eq("form_id", formId);
      if (!count) return { error: "Add a question before publishing." };
    }
    const { data, error } = await admin
      .from("form_definitions")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("organization_id", org)
      .eq("id", formId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return { error: friendly["Form unavailable"] };
    await logAuditEvent({
      organizationId: org,
      actorUserId: session.user.id,
      action: status === "published" ? "form.published" : "form.closed",
      resourceType: "form",
      resourceId: formId,
    });
    refresh();
    return {
      success:
        status === "published"
          ? "Form published. Employees can fill it in from Forms."
          : "Form closed. Employees can no longer submit it.",
    };
  } catch (error) {
    if (isRedirect(error)) throw error;
    return { error: errorText(error, "Could not update the form. Try again.") };
  }
}

export async function duplicateForm(formId: string): Promise<FormResult> {
  if (!isId(formId)) return { error: "Invalid form." };
  try {
    const { session, org, admin } = await context(HR);
    const { data: form, error } = await admin
      .from("form_definitions")
      .select(
        "name, description, approval_mode, department_ids, form_fields(key, label, field_type, required, help, options, sort_order)",
      )
      .eq("organization_id", org)
      .eq("id", formId)
      .maybeSingle();
    if (error) throw error;
    if (!form) return { error: friendly["Form unavailable"] };
    const fields = [...((form.form_fields ?? []) as { sort_order: number; field_type: string }[])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((field) => ({ ...field, fieldType: field.field_type }));
    const { data, error: saveError } = await admin.rpc("form_save", {
      p_org: org,
      p_user: session.user.id,
      p_form: {
        name: `${form.name}`.slice(0, 113) + " (copy)",
        description: form.description,
        approvalMode: form.approval_mode,
        departmentIds: form.department_ids ?? [],
        fields,
      },
    });
    if (saveError) throw saveError;
    refresh();
    return { id: data as string, success: "Duplicated as a new draft." };
  } catch (error) {
    if (isRedirect(error)) throw error;
    return { error: errorText(error, "Could not duplicate the form. Try again.") };
  }
}

type SubmitField = {
  key: string;
  label: string;
  field_type: FormFieldType;
  required: boolean;
  options: string[];
  sort_order: number;
};

export async function submitForm(formData: FormData): Promise<FormResult> {
  if (!(await hasModule("forms"))) return NOT_IN_PLAN;
  const formId = formData.get("formId");
  if (!isId(formId)) return { error: "Choose a form." };
  const uploaded: string[] = [];
  let submissionId: string | null = null;
  let admin: ReturnType<typeof createAdminClient> | null = null;
  try {
    const ctx = await context(["employee"]);
    admin = ctx.admin;
    const { session, org } = ctx;
    const employeeId = session.membership.employeeId;
    if (!employeeId) return { error: "No employee record linked to this account." };

    const [{ data: form, error }, { data: employee }] = await Promise.all([
      admin
        .from("form_definitions")
        .select(
          "id, name, approval_mode, department_ids, status, form_fields(key, label, field_type, required, options, sort_order)",
        )
        .eq("organization_id", org)
        .eq("id", formId)
        .maybeSingle(),
      admin
        .from("employees")
        .select("department_id")
        .eq("organization_id", org)
        .eq("id", employeeId)
        .maybeSingle(),
    ]);
    if (error) throw error;
    const audience = (form?.department_ids ?? []) as string[];
    if (
      !form ||
      form.status !== "published" ||
      (audience.length > 0 && !audience.includes(employee?.department_id ?? ""))
    ) {
      return { error: friendly["Form unavailable"] };
    }
    const fields = [...((form.form_fields ?? []) as SubmitField[])].sort(
      (a, b) => a.sort_order - b.sort_order,
    );
    if (!fields.length) return { error: "This form has no questions." };

    const raw: Record<string, FormAnswer> = {};
    for (const field of fields) {
      if (field.field_type === "multi") {
        raw[field.key] = formData
          .getAll(`answer.${field.key}`)
          .filter((v): v is string => typeof v === "string");
      } else if (field.field_type !== "file") {
        const value = formData.get(`answer.${field.key}`);
        raw[field.key] = typeof value === "string" ? value : "";
      }
    }
    const validated = validateFormSubmission(
      fields.map((field) => ({
        key: field.key,
        label: field.label,
        fieldType: field.field_type,
        required: field.required,
        options: field.options,
      })),
      raw,
    );
    if (!validated.ok) return { error: validated.error };

    const files: { field: SubmitField; file: File }[] = [];
    for (const field of fields.filter((item) => item.field_type === "file")) {
      const file = formData.get(`file.${field.key}`);
      if (!(file instanceof File) || file.size === 0) {
        if (field.required) return { error: `${field.label} is required.` };
        continue;
      }
      if (file.size > FILE_MAX_BYTES) return { error: `${field.label} must be 5 MB or smaller.` };
      if (!FILE_TYPES.includes(file.type))
        return { error: `${field.label} must be a PDF, JPG or PNG.` };
      files.push({ field, file });
    }

    const recordOnly = form.approval_mode === "record";
    const { data: inserted, error: insertError } = await admin
      .from("form_submissions")
      .insert({
        organization_id: org,
        form_id: form.id,
        employee_id: employeeId,
        values: validated.values,
        status: recordOnly ? "approved" : "draft",
        record_only: recordOnly,
      })
      .select("id")
      .single();
    if (insertError || !inserted) throw insertError ?? new Error("insert failed");
    const sid: string = inserted.id;
    submissionId = sid;

    const answers: Record<string, Answer> = { ...validated.values };
    for (const { field, file } of files) {
      const name = file.name.replace(/[^\w.\- ()]/g, "_").slice(-120) || "attachment";
      const fileId = await uploadOrganizationFile({
        organizationId: org,
        category: "form-attachments",
        fileName: name,
        contentType: file.type,
        body: new Uint8Array(await file.arrayBuffer()),
        uploadedByUserId: session.user.id,
      });
      uploaded.push(fileId);
      const { error: linkError } = await admin.from("form_submission_files").insert({
        file_id: fileId,
        organization_id: org,
        submission_id: sid,
        field_key: field.key,
      });
      if (linkError) throw linkError;
      answers[field.key] = { fileId, name, size: file.size } satisfies FileAnswer;
    }
    if (files.length) {
      const { error: updateError } = await admin
        .from("form_submissions")
        .update({ values: answers })
        .eq("id", sid);
      if (updateError) throw updateError;
    }

    if (!recordOnly) {
      await submitSourceRecordForApproval({
        organizationId: org,
        requesterEmployeeId: employeeId,
        requestType: "custom_form",
        sourceTable: "form_submissions",
        sourceId: sid,
        payload: {
          formName: form.name,
          answers: fields
            .filter((field) => answers[field.key] !== undefined)
            .map((field) => {
              const value = answers[field.key]!;
              return {
                label: field.label,
                value: answerText({ fieldType: field.field_type }, value),
                ...(typeof value === "object" && "fileId" in value ? { fileId: value.fileId } : {}),
              };
            }),
        },
        actorUserId: session.user.id,
        client: admin,
      });
    } else {
      await logAuditEvent({
        organizationId: org,
        actorUserId: session.user.id,
        action: "form.recorded",
        resourceType: "form_submission",
        resourceId: sid,
      });
    }

    refresh();
    revalidatePath("/employee/dashboard");
    return {
      id: sid,
      success: recordOnly
        ? "Saved to your record."
        : "Submitted for approval. We’ll notify you when it’s decided.",
    };
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (admin && submissionId) {
      const { data: row } = await admin
        .from("form_submissions")
        .select("approval_request_id, record_only")
        .eq("id", submissionId)
        .maybeSingle();
      if (row && !row.approval_request_id) {
        await Promise.allSettled(uploaded.map((id) => hardDeleteOrganizationFile(id)));
        await admin.from("form_submissions").delete().eq("id", submissionId);
      }
    }
    return { error: errorText(error, "Could not submit the form. Try again.") };
  }
}

export async function withdrawSubmission(submissionId: string): Promise<FormResult> {
  if (!isId(submissionId)) return { error: "Invalid submission." };
  try {
    const { session, org, admin } = await context(["employee"]);
    const employeeId = session.membership.employeeId;
    if (!employeeId) return { error: "No employee record linked to this account." };
    const { error } = await admin.rpc("form_withdraw", {
      p_org: org,
      p_employee: employeeId,
      p_submission: submissionId,
    });
    if (error) return { error: errorText(error, "Could not withdraw the request. Try again.") };
    await logAuditEvent({
      organizationId: org,
      actorUserId: session.user.id,
      action: "form.withdrawn",
      resourceType: "form_submission",
      resourceId: submissionId,
    });
    refresh();
    return { success: "Request withdrawn. The approval was cancelled." };
  } catch (error) {
    if (isRedirect(error)) throw error;
    return { error: errorText(error, "Could not withdraw the request. Try again.") };
  }
}
