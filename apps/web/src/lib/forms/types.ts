import type { FormFieldType } from "@hrms/domain";

export const fieldTypes: [FormFieldType, string][] = [
  ["text", "Short answer"],
  ["long", "Long answer"],
  ["number", "Number"],
  ["date", "Date"],
  ["boolean", "Yes / no"],
  ["select", "Dropdown"],
  ["multi", "Multiple choice"],
  ["file", "File attachment"],
];
export const fieldTypeLabel = Object.fromEntries(fieldTypes) as Record<FormFieldType, string>;
export const choiceTypes = new Set<FormFieldType>(["select", "multi"]);

export const FILE_MAX_BYTES = 5 * 1024 * 1024;
export const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const FILE_HINT = "PDF, JPG or PNG · up to 5 MB";

export type FormStatus = "draft" | "published" | "closed";
export type ApprovalMode = "approval" | "record";

export type Field = {
  id: string;
  key: string;
  label: string;
  fieldType: FormFieldType;
  required: boolean;
  help: string;
  options: string[];
};

export type FormSummary = {
  id: string;
  name: string;
  description: string;
  approvalMode: ApprovalMode;
  fields: Field[];
};

export type FileAnswer = { fileId: string; name: string; size: number };
export type Answer = string | string[] | FileAnswer;

export type SubmissionStatus = "Pending" | "Approved" | "Rejected" | "Saved" | "Withdrawn";

export type MySubmission = {
  id: string;
  formId: string;
  formName: string;
  approvalMode: ApprovalMode;
  fields: Field[];
  values: Record<string, Answer>;
  status: SubmissionStatus;
  submittedAt: string;
  decidedAt: string | null;
  note: string | null;
};

export type EmployeeFormsData = {
  forms: FormSummary[];
  submissions: MySubmission[];
};

export type HrForm = FormSummary & {
  status: FormStatus;
  departmentIds: string[];
  responses: number;
  pending: number;
};

export type Response = {
  id: string;
  employee: string;
  department: string | null;
  values: Record<string, Answer>;
  status: SubmissionStatus;
  submittedAt: string;
};

export type HrFormsData = {
  forms: HrForm[];
  departments: { id: string; name: string }[];
  responseFormId: string | null;
  responses: Response[];
};

export type DraftField = {
  id?: string;
  label: string;
  fieldType: FormFieldType;
  required: boolean;
  help: string;
  options: string[];
};

export type FormDraft = {
  id?: string;
  name: string;
  description: string;
  approvalMode: ApprovalMode;
  departmentIds: string[];
  fields: DraftField[];
};

export type FormResult = { error?: string; success?: string; id?: string };

export const isFileAnswer = (value: unknown): value is FileAnswer =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  "fileId" in (value as object);

export function answerText(field: Pick<Field, "fieldType">, value: Answer | undefined): string {
  if (value == null || value === "") return "—";
  if (isFileAnswer(value)) return value.name;
  if (Array.isArray(value)) return value.join(", ");
  if (field.fieldType === "boolean") return value === "true" ? "Yes" : "No";
  if (field.fieldType === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  return value;
}

export function submissionStatus(status: string, recordOnly: boolean): SubmissionStatus {
  if (status === "approved") return recordOnly ? "Saved" : "Approved";
  if (status === "rejected") return "Rejected";
  if (status === "cancelled" || status === "revoked") return "Withdrawn";
  return "Pending";
}

export const isId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
