export type FormField = {
  key: string;
  label: string;
  fieldType: "text" | "number" | "date" | "boolean";
  required: boolean;
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Keeps answers for the fields on the form and drops every other key.
 * A blank required field, a non-finite number, or a date that is not
 * YYYY-MM-DD fails on the first field in `fields` order.
 */
export function validateFormSubmission(
  fields: FormField[],
  values: Record<string, string>,
): { ok: true; values: Record<string, string> } | { ok: false; error: string } {
  const kept: Record<string, string> = {};

  for (const field of fields) {
    const raw = values[field.key];
    const text = raw == null ? "" : String(raw).trim();

    if (text === "") {
      if (field.required) {
        return { ok: false, error: `${field.label} is required.` };
      }
      continue;
    }

    if (field.fieldType === "number" && !Number.isFinite(Number(text))) {
      return { ok: false, error: `${field.label} must be a number.` };
    }

    if (field.fieldType === "date" && !DATE_PATTERN.test(text)) {
      return { ok: false, error: `${field.label} must be a date.` };
    }

    kept[field.key] = text;
  }

  return { ok: true, values: kept };
}
