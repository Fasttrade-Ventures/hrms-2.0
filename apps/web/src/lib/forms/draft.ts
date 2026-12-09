import type { FormField } from "@hrms/domain";

export type DraftFormField = Pick<FormField, "key" | "label" | "fieldType" | "required">;

const FIELD_TYPES = new Set<FormField["fieldType"]>(["text", "number", "date", "boolean"]);

/** Turns a label or an explicit key into a form-field key. */
export function formFieldKey(label: string, explicitKey: string): string {
  const source = (explicitKey.trim() || label).trim().toLowerCase();
  const slug = source
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
  if (!slug) return "";
  const keyed = /^[a-z]/.test(slug) ? slug : `field_${slug}`;
  return keyed.slice(0, 64).replace(/_+$/g, "");
}

export function parseFormFieldDrafts(
  input: unknown,
): { ok: true; fields: DraftFormField[] } | { ok: false; error: string } {
  if (!Array.isArray(input) || input.length === 0) {
    return { ok: false, error: "Add at least one field." };
  }
  if (input.length > 40) {
    return { ok: false, error: "A form can have at most 40 fields." };
  }

  const fields: DraftFormField[] = [];
  const seen = new Set<string>();

  for (const item of input) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Each field needs a label." };
    }
    const row = item as Record<string, unknown>;
    const label = typeof row.label === "string" ? row.label.trim() : "";
    if (!label) return { ok: false, error: "Each field needs a label." };
    if (label.length > 120) {
      return { ok: false, error: "Field labels must be 120 characters or fewer." };
    }

    const explicit = typeof row.key === "string" ? row.key : "";
    const key = formFieldKey(label, explicit);
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(key)) {
      return { ok: false, error: `"${label}" needs a key that starts with a letter.` };
    }
    if (seen.has(key)) {
      return { ok: false, error: `Field key "${key}" is used more than once.` };
    }
    seen.add(key);

    const fieldType = typeof row.fieldType === "string" ? row.fieldType : "";
    if (!FIELD_TYPES.has(fieldType as FormField["fieldType"])) {
      return { ok: false, error: `${label} must be text, number, date, or yes/no.` };
    }

    fields.push({
      key,
      label,
      fieldType: fieldType as FormField["fieldType"],
      required: row.required === true,
    });
  }

  return { ok: true, fields };
}
