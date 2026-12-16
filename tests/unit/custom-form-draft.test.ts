import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { REQUEST_TYPE_LABELS, type ApprovalRequestType, type ApprovalSourceTable } from "@/lib/approvals/types";
import { parseFormFieldDrafts } from "@/lib/forms/draft";

const root = resolve(__dirname, "../..");

describe("parseFormFieldDrafts", () => {
  it("builds keys from labels and rejects a duplicate", () => {
    expect(
      parseFormFieldDrafts([
        { label: "Reason", fieldType: "text", required: true },
        { label: "When", key: "when", fieldType: "date", required: false },
      ]),
    ).toEqual({
      ok: true,
      fields: [
        { key: "reason", label: "Reason", fieldType: "text", required: true },
        { key: "when", label: "When", fieldType: "date", required: false },
      ],
    });

    expect(
      parseFormFieldDrafts([
        { label: "Reason", fieldType: "text", required: true },
        { label: "Reason again", key: "reason", fieldType: "text", required: false },
      ]),
    ).toEqual({ ok: false, error: 'Field key "reason" is used more than once.' });
  });
});

describe("custom form approvals", () => {
  it("registers custom_form and leaves shift swap off the request type", () => {
    const labels: Record<ApprovalRequestType, string> = REQUEST_TYPE_LABELS;
    const source: ApprovalSourceTable = "form_submissions";

    expect(labels.custom_form).toBe("Form");
    expect(source).toBe("form_submissions");
    expect(Object.keys(labels)).not.toContain("shift_swap");

    const editor = readFileSync(
      resolve(root, "apps/web/src/components/hr/organization/approval-workflows/approval-workflow-editor.tsx"),
      "utf8",
    );
    expect(editor).toContain('{ value: "custom_form", label: "Custom form" }');
    expect(editor).toContain('{ value: "shift_swap", label: "Shift Swap" }');
  });
});
