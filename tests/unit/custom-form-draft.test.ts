import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  REQUEST_TYPE_LABELS,
  type ApprovalRequestType,
  type ApprovalSourceTable,
} from "@/lib/approvals/types";
import { formFieldKey, parseFormDraft } from "@/lib/forms/draft";

const root = resolve(__dirname, "../..");
const existing = "11111111-1111-4111-8111-111111111111";
const base = {
  name: " Equipment request ",
  description: "",
  approvalMode: "approval",
  departmentIds: [],
};

describe("parseFormDraft", () => {
  it("builds unique keys for new questions and keeps stored keys", () => {
    expect(formFieldKey("Amount (RM)")).toBe("amount_rm");
    expect(formFieldKey("2nd choice")).toBe("field_2nd_choice");

    const parsed = parseFormDraft(
      {
        ...base,
        fields: [
          {
            id: existing,
            label: "Reason",
            fieldType: "text",
            required: true,
            help: "",
            options: [],
          },
          { label: "Reason", fieldType: "long", required: false, help: " Why ", options: [] },
          {
            label: "Size",
            fieldType: "select",
            required: true,
            help: "",
            options: ["S", " M ", "S", ""],
          },
        ],
      },
      new Map([[existing, "reason"]]),
    );
    expect(parsed).toEqual({
      ok: true,
      form: {
        name: "Equipment request",
        description: "",
        approvalMode: "approval",
        departmentIds: [],
        fields: [
          {
            id: existing,
            label: "Reason",
            fieldType: "text",
            required: true,
            help: "",
            options: [],
          },
          {
            key: "reason_2",
            label: "Reason",
            fieldType: "long",
            required: false,
            help: "Why",
            options: [],
          },
          {
            key: "size",
            label: "Size",
            fieldType: "select",
            required: true,
            help: "",
            options: ["S", "M"],
          },
        ],
      },
    });
  });

  it("rejects incomplete forms and questions from another form", () => {
    const field = {
      label: "Pick",
      fieldType: "multi",
      required: false,
      help: "",
      options: ["One"],
    };
    expect(parseFormDraft({ ...base, fields: [field] })).toEqual({
      ok: false,
      error: '"Pick" needs at least two options.',
    });
    expect(parseFormDraft({ ...base, name: " ", fields: [field] })).toEqual({
      ok: false,
      error: "Enter a form name.",
    });
    expect(parseFormDraft({ ...base, fields: [] })).toEqual({
      ok: false,
      error: "Add at least one question.",
    });
    expect(
      parseFormDraft({ ...base, fields: [{ ...field, id: existing, fieldType: "text" }] }),
    ).toEqual({ ok: false, error: "Invalid question." });
    expect(parseFormDraft({ ...base, approvalMode: "auto", fields: [field] })).toMatchObject({
      ok: false,
    });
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
      resolve(
        root,
        "apps/web/src/components/hr/organization/approval-workflows/approval-workflow-editor.tsx",
      ),
      "utf8",
    );
    expect(editor).toContain('{ value: "custom_form", label: "Custom form" }');
    expect(editor).toContain('{ value: "shift_swap", label: "Shift Swap" }');
  });
});
