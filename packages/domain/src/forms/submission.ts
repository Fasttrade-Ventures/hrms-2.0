export type FormFieldType =
  "text" | "long" | "number" | "date" | "boolean" | "select" | "multi" | "file";

export type FormField = {
  key: string;
  label: string;
  fieldType: FormFieldType;
  required: boolean;
  options?: string[];
};

export type FormAnswer = string | string[];

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LENGTH: Partial<Record<FormFieldType, number>> = { text: 500, long: 5000 };

/**
 * Keeps answers for the fields on the form and drops every other key.
 * Fails on the first invalid field in `fields` order. File fields are
 * skipped: the caller stores the upload and checks whether it is required.
 */
export function validateFormSubmission(
  fields: FormField[],
  values: Record<string, FormAnswer | undefined>,
): { ok: true; values: Record<string, FormAnswer> } | { ok: false; error: string } {
  const kept: Record<string, FormAnswer> = {};

  for (const field of fields) {
    if (field.fieldType === "file") continue;
    const raw = values[field.key];

    if (field.fieldType === "multi") {
      const picked = [
        ...new Set((Array.isArray(raw) ? raw : raw ? [raw] : []).map((v) => String(v).trim())),
      ].filter(Boolean);
      if (!picked.length) {
        if (field.required) return { ok: false, error: `${field.label} is required.` };
        continue;
      }
      if (picked.some((value) => !(field.options ?? []).includes(value))) {
        return { ok: false, error: `Choose ${field.label} from the list.` };
      }
      kept[field.key] = picked;
      continue;
    }

    const text = raw == null ? "" : String(Array.isArray(raw) ? (raw[0] ?? "") : raw).trim();

    if (text === "") {
      if (field.required) {
        return { ok: false, error: `${field.label} is required.` };
      }
      continue;
    }

    const max = MAX_LENGTH[field.fieldType];
    if (max && text.length > max) {
      return { ok: false, error: `${field.label} must be ${max} characters or fewer.` };
    }

    if (field.fieldType === "number" && !Number.isFinite(Number(text))) {
      return { ok: false, error: `${field.label} must be a number.` };
    }

    if (field.fieldType === "date" && !DATE_PATTERN.test(text)) {
      return { ok: false, error: `${field.label} must be a date.` };
    }

    if (field.fieldType === "select" && !(field.options ?? []).includes(text)) {
      return { ok: false, error: `Choose ${field.label} from the list.` };
    }

    if (field.fieldType === "boolean" && text !== "true") {
      if (field.required) return { ok: false, error: `${field.label} is required.` };
      continue;
    }

    kept[field.key] = text;
  }

  return { ok: true, values: kept };
}
