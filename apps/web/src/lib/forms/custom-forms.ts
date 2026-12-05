import type { FormField } from "@hrms/domain";

import { requireRole } from "@/lib/auth/session";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type SavedFormField = FormField & { id: string; sortOrder: number };

export type SavedForm = {
  id: string;
  name: string;
  createdAt: string;
  fields: SavedFormField[];
};

export type FormSubmissionRow = {
  id: string;
  formId: string;
  formName: string;
  values: Record<string, string>;
  status: string;
  createdAt: string;
};

type FieldRow = {
  id: string;
  key: string;
  label: string;
  field_type: string;
  required: boolean;
  sort_order: number;
};

const FIELD_TYPES = new Set<FormField["fieldType"]>(["text", "number", "date", "boolean"]);

function mapField(row: FieldRow): SavedFormField | null {
  if (!FIELD_TYPES.has(row.field_type as FormField["fieldType"])) return null;
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    fieldType: row.field_type as FormField["fieldType"],
    required: row.required,
    sortOrder: row.sort_order,
  };
}

function mapForm(row: {
  id: string;
  name: string;
  created_at: string;
  form_fields: FieldRow[] | null;
}): SavedForm {
  const fields = (row.form_fields ?? [])
    .map(mapField)
    .filter((field): field is SavedFormField => field !== null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return { id: row.id, name: row.name, createdAt: row.created_at, fields };
}

export async function listHrForms(): Promise<SavedForm[]> {
  await requireRole("hr_administrator", "organization_owner");
  const organizationId = await requireOrganizationId();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("form_definitions")
    .select("id, name, created_at, form_fields(id, key, label, field_type, required, sort_order)")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapForm(row as {
    id: string;
    name: string;
    created_at: string;
    form_fields: FieldRow[] | null;
  }));
}

export async function listEmployeeForms(): Promise<SavedForm[]> {
  const { organizationId } = await requireEmployeeContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("form_definitions")
    .select("id, name, created_at, form_fields(id, key, label, field_type, required, sort_order)")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapForm(row as {
    id: string;
    name: string;
    created_at: string;
    form_fields: FieldRow[] | null;
  }));
}

function asStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (item == null) continue;
    out[key] = String(item);
  }
  return out;
}

export async function listMyFormSubmissions(): Promise<FormSubmissionRow[]> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("form_submissions")
    .select("id, form_id, values, status, created_at, form_definitions(name)")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const definition = row.form_definitions as { name?: string } | { name?: string }[] | null;
    const formName = Array.isArray(definition) ? definition[0]?.name : definition?.name;
    return {
      id: row.id,
      formId: row.form_id,
      formName: formName || "Form",
      values: asStringRecord(row.values),
      status: row.status,
      createdAt: row.created_at,
    };
  });
}
