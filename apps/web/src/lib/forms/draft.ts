import type { FormFieldType } from "@hrms/domain";

import { choiceTypes, fieldTypes, isId, type FormDraft } from "./types";

const FIELD_TYPES = new Set<FormFieldType>(fieldTypes.map(([type]) => type));

export type SavedDraftField = {
  id?: string;
  key?: string;
  label: string;
  fieldType: FormFieldType;
  required: boolean;
  help: string;
  options: string[];
};

export type ParsedFormDraft = Omit<FormDraft, "fields"> & { fields: SavedDraftField[] };

/** Turns a label into a form-field key. */
export function formFieldKey(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const keyed = /^[a-z]/.test(slug) ? slug : `field_${slug}`;
  return keyed.slice(0, 56).replace(/_+$/g, "") || "field";
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * Validates a form from the builder. New questions get a unique key from their
 * label; existing questions keep the key stored in `existingKeys`.
 */
export function parseFormDraft(
  input: unknown,
  existingKeys: Map<string, string> = new Map(),
): { ok: true; form: ParsedFormDraft } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Invalid form." };
  const row = input as Record<string, unknown>;

  const id = row.id == null || row.id === "" ? undefined : row.id;
  if (id !== undefined && !isId(id)) return { ok: false, error: "Invalid form." };
  const name = text(row.name);
  if (!name) return { ok: false, error: "Enter a form name." };
  if (name.length > 120) return { ok: false, error: "Form names must be 120 characters or fewer." };
  const description = text(row.description);
  if (description.length > 1000) {
    return { ok: false, error: "Descriptions must be 1,000 characters or fewer." };
  }
  if (row.approvalMode !== "approval" && row.approvalMode !== "record") {
    return { ok: false, error: "Choose what happens after someone submits." };
  }
  const departmentIds = Array.isArray(row.departmentIds) ? [...new Set(row.departmentIds)] : null;
  if (!departmentIds || departmentIds.length > 100 || !departmentIds.every(isId)) {
    return { ok: false, error: "Choose valid departments." };
  }

  if (!Array.isArray(row.fields) || row.fields.length === 0) {
    return { ok: false, error: "Add at least one question." };
  }
  if (row.fields.length > 40) return { ok: false, error: "A form can have at most 40 questions." };

  const used = new Set(existingKeys.values());
  const fields: SavedDraftField[] = [];
  for (const item of row.fields) {
    if (!item || typeof item !== "object")
      return { ok: false, error: "Give every question a label." };
    const field = item as Record<string, unknown>;
    const label = text(field.label);
    if (!label) return { ok: false, error: "Give every question a label." };
    if (label.length > 200)
      return { ok: false, error: "Questions must be 200 characters or fewer." };
    const fieldType = field.fieldType as FormFieldType;
    if (!FIELD_TYPES.has(fieldType))
      return { ok: false, error: `Choose an answer type for "${label}".` };
    const help = text(field.help);
    if (help.length > 200)
      return { ok: false, error: "Help text must be 200 characters or fewer." };

    let options: string[] = [];
    if (choiceTypes.has(fieldType)) {
      options = [
        ...new Set((Array.isArray(field.options) ? field.options : []).map(text).filter(Boolean)),
      ];
      if (options.length < 2) return { ok: false, error: `"${label}" needs at least two options.` };
      if (options.length > 20)
        return { ok: false, error: `"${label}" can have at most 20 options.` };
      if (options.some((option) => option.length > 100)) {
        return { ok: false, error: "Options must be 100 characters or fewer." };
      }
    }

    const fieldId = field.id == null || field.id === "" ? undefined : field.id;
    let key: string | undefined;
    if (fieldId !== undefined) {
      if (!isId(fieldId) || !existingKeys.has(fieldId))
        return { ok: false, error: "Invalid question." };
    } else {
      const base = formFieldKey(label);
      key = base;
      for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
      used.add(key);
    }

    fields.push({
      ...(fieldId ? { id: fieldId } : { key }),
      label,
      fieldType,
      required: field.required === true,
      help,
      options,
    });
  }

  return {
    ok: true,
    form: {
      ...(id ? { id } : {}),
      name,
      description,
      approvalMode: row.approvalMode,
      departmentIds,
      fields,
    },
  };
}
