import type { FormFieldType } from "@hrms/domain";

import { requireModule } from "@/lib/entitlements";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  isId,
  submissionStatus,
  type Answer,
  type ApprovalMode,
  type EmployeeFormsData,
  type Field,
  type FormStatus,
  type HrFormsData,
} from "./types";

type FieldRow = {
  id: string;
  key: string;
  label: string;
  field_type: FormFieldType;
  required: boolean;
  help: string;
  options: string[];
  sort_order: number;
};

const FIELDS = "form_fields(id, key, label, field_type, required, help, options, sort_order)";

const one = <T>(value: T | T[] | null | undefined): T | null =>
  (Array.isArray(value) ? value[0] : value) ?? null;

function mapFields(rows: FieldRow[] | null | undefined): Field[] {
  return [...(rows ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((row) => ({
      id: row.id,
      key: row.key,
      label: row.label,
      fieldType: row.field_type,
      required: row.required,
      help: row.help ?? "",
      options: row.options ?? [],
    }));
}

const values = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, Answer>)
    : {};

async function context(...roles: string[]) {
  const session = await requireRole(...roles);
  const org = await requireOrganizationId();
  if (org !== session.membership.organizationId) throw new Error("Select your own organisation.");
  return { session, org, admin: createAdminClient() };
}

export async function loadEmployeeForms(): Promise<EmployeeFormsData> {
  await requireModule("forms");
  const { session, org, admin } = await context("employee");
  const employeeId = session.membership.employeeId;
  if (!employeeId) throw new Error("No employee record linked to this account.");

  const [employee, forms, submissions] = await Promise.all([
    admin
      .from("employees")
      .select("department_id")
      .eq("organization_id", org)
      .eq("id", employeeId)
      .maybeSingle(),
    admin
      .from("form_definitions")
      .select(`id, name, description, approval_mode, department_ids, ${FIELDS}`)
      .eq("organization_id", org)
      .eq("status", "published")
      .order("name"),
    admin
      .from("form_submissions")
      .select(
        `id, form_id, values, status, record_only, created_at,
         form_definitions(name, approval_mode, ${FIELDS}),
         approval_requests(resolved_at, approval_steps(status, comment))`,
      )
      .eq("organization_id", org)
      .eq("employee_id", employeeId)
      .neq("status", "draft")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (employee.error || forms.error || submissions.error) {
    throw new Error("Could not load forms. Please try again.");
  }
  const department = employee.data?.department_id ?? null;

  return {
    forms: (forms.data ?? [])
      .filter((form) => {
        const ids = (form.department_ids ?? []) as string[];
        return !ids.length || (department !== null && ids.includes(department));
      })
      .map((form) => ({
        id: form.id,
        name: form.name,
        description: form.description ?? "",
        approvalMode: form.approval_mode as ApprovalMode,
        fields: mapFields(form.form_fields as FieldRow[]),
      })),
    submissions: (submissions.data ?? []).map((row) => {
      const form = one(row.form_definitions as unknown) as {
        name: string;
        approval_mode: ApprovalMode;
        form_fields: FieldRow[];
      } | null;
      const request = one(row.approval_requests as unknown) as {
        resolved_at: string | null;
        approval_steps: { status: string; comment: string | null }[] | null;
      } | null;
      const status = submissionStatus(row.status, row.record_only);
      const note =
        status === "Rejected"
          ? ((request?.approval_steps ?? []).find((step) => step.status === "rejected")?.comment ??
            null)
          : null;
      return {
        id: row.id,
        formId: row.form_id,
        formName: form?.name ?? "Form",
        approvalMode: row.record_only ? "record" : "approval",
        fields: mapFields(form?.form_fields),
        values: values(row.values),
        status,
        submittedAt: row.created_at,
        decidedAt:
          status === "Approved" || status === "Rejected" ? (request?.resolved_at ?? null) : null,
        note,
      };
    }),
  };
}

export async function loadHrForms(requestedFormId?: string): Promise<HrFormsData> {
  await requireModule("forms");
  const { org, admin } = await context("hr_administrator", "organization_owner");

  const [forms, counts, departments] = await Promise.all([
    admin
      .from("form_definitions")
      .select(`id, name, description, approval_mode, department_ids, status, ${FIELDS}`)
      .eq("organization_id", org)
      .order("created_at", { ascending: false }),
    admin
      .from("form_submissions")
      .select("form_id, status")
      .eq("organization_id", org)
      .neq("status", "draft")
      .limit(20000),
    admin.from("departments").select("id, name").eq("organization_id", org).order("name"),
  ]);
  if (forms.error || counts.error || departments.error) {
    throw new Error("Could not load forms. Please try again.");
  }

  const tally = new Map<string, { responses: number; pending: number }>();
  for (const row of counts.data ?? []) {
    const entry = tally.get(row.form_id) ?? { responses: 0, pending: 0 };
    entry.responses++;
    if (row.status === "pending") entry.pending++;
    tally.set(row.form_id, entry);
  }

  const hrForms = (forms.data ?? []).map((form) => ({
    id: form.id,
    name: form.name,
    description: form.description ?? "",
    approvalMode: form.approval_mode as ApprovalMode,
    status: form.status as FormStatus,
    departmentIds: (form.department_ids ?? []) as string[],
    fields: mapFields(form.form_fields as FieldRow[]),
    responses: tally.get(form.id)?.responses ?? 0,
    pending: tally.get(form.id)?.pending ?? 0,
  }));

  const answered = hrForms.filter((form) => form.responses > 0);
  const responseFormId =
    (isId(requestedFormId) && answered.find((form) => form.id === requestedFormId)?.id) ||
    answered[0]?.id ||
    null;

  let responses: HrFormsData["responses"] = [];
  if (responseFormId) {
    const { data, error } = await admin
      .from("form_submissions")
      .select(
        "id, values, status, record_only, created_at, employees(full_name, departments(name))",
      )
      .eq("organization_id", org)
      .eq("form_id", responseFormId)
      .neq("status", "draft")
      .order("created_at", { ascending: false })
      .limit(2000);
    if (error) throw new Error("Could not load responses. Please try again.");
    responses = (data ?? []).map((row) => {
      const employee = one(row.employees as unknown) as {
        full_name: string;
        departments: { name: string } | { name: string }[] | null;
      } | null;
      return {
        id: row.id,
        employee: employee?.full_name ?? "Former employee",
        department: one(employee?.departments)?.name ?? null,
        values: values(row.values),
        status: submissionStatus(row.status, row.record_only),
        submittedAt: row.created_at,
      };
    });
  }

  return { forms: hrForms, departments: departments.data ?? [], responseFormId, responses };
}
