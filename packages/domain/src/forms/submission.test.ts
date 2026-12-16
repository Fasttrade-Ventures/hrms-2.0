import { describe, expect, it } from "vitest";

import { validateFormSubmission, type FormField } from "./submission";

const fields: FormField[] = [
  { key: "reason", label: "Reason", fieldType: "text", required: true },
  { key: "amount", label: "Amount", fieldType: "number", required: true },
  { key: "when", label: "When", fieldType: "date", required: false },
];

describe("validateFormSubmission", () => {
  it("keeps a complete submission and drops unknown keys", () => {
    expect(validateFormSubmission(fields, { reason: "Tools", amount: "12.50", extra: "no" })).toEqual({
      ok: true,
      values: { reason: "Tools", amount: "12.50" },
    });
  });

  it("names the first invalid field", () => {
    expect(validateFormSubmission(fields, { reason: " ", amount: "12" })).toEqual({
      ok: false,
      error: "Reason is required.",
    });
    expect(validateFormSubmission(fields, { reason: "Tools", amount: "abc" })).toEqual({
      ok: false,
      error: "Amount must be a number.",
    });
    expect(validateFormSubmission(fields, { reason: "Tools", amount: "1", when: "tomorrow" })).toEqual({
      ok: false,
      error: "When must be a date.",
    });
  });

  it("rejects a blank required yes/no and drops a blank optional date", () => {
    const withConfirm: FormField[] = [
      ...fields,
      { key: "confirm", label: "Confirm", fieldType: "boolean", required: true },
    ];
    expect(validateFormSubmission(withConfirm, { reason: "Tools", amount: "1" })).toEqual({
      ok: false,
      error: "Confirm is required.",
    });
    expect(validateFormSubmission(fields, { reason: "Tools", amount: "1", when: " " })).toEqual({
      ok: true,
      values: { reason: "Tools", amount: "1" },
    });
    expect(validateFormSubmission(fields, { reason: "Tools", amount: "Infinity" })).toEqual({
      ok: false,
      error: "Amount must be a number.",
    });
  });
});
