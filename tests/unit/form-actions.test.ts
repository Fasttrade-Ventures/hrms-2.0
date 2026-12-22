import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveForm, submitForm, withdrawSubmission } from "@/lib/forms/actions";

const { rpc, from, requireRole, writeOrg, submitForApproval, upload, audit } = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  requireRole: vi.fn(),
  writeOrg: vi.fn(),
  submitForApproval: vi.fn(),
  upload: vi.fn(),
  audit: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc, from }) }));
vi.mock("@/lib/auth/session", () => ({ requireRole }));
vi.mock("@/lib/auth/organization-context", () => ({ requireOrganizationIdForWrite: writeOrg }));
vi.mock("@/lib/approvals/service", () => ({ submitSourceRecordForApproval: submitForApproval }));
vi.mock("@/lib/files/storage", () => ({
  uploadOrganizationFile: upload,
  hardDeleteOrganizationFile: vi.fn(),
}));
vi.mock("@/lib/audit/log-event", () => ({ logAuditEvent: audit }));
vi.mock("@/lib/entitlements", () => ({ hasModule: async () => true, requireModule: async () => undefined }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const formId = "22222222-2222-4222-8222-222222222222";
const submissionId = "33333333-3333-4333-8333-333333333333";
const employeeId = "44444444-4444-4444-8444-444444444444";

/** Chainable query stub that resolves to `result` wherever the chain ends. */
function query(result: unknown) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "insert", "update", "delete"]) {
    chain[method] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(async () => result);
  chain.single = vi.fn(async () => result);
  chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return chain;
}

function publishedForm(approvalMode: "approval" | "record", fields: object[]) {
  return {
    data: {
      id: formId,
      name: "Equipment request",
      approval_mode: approvalMode,
      department_ids: [],
      status: "published",
      form_fields: fields,
    },
    error: null,
  };
}

const reason = {
  key: "reason",
  label: "Reason",
  field_type: "text",
  required: true,
  options: [],
  sort_order: 0,
};
const receipt = {
  key: "receipt",
  label: "Receipt",
  field_type: "file",
  required: true,
  options: [],
  sort_order: 1,
};

describe("forms actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireRole.mockResolvedValue({
      user: { id: "user-1" },
      membership: { organizationId: org, employeeId },
    });
    writeOrg.mockResolvedValue(org);
  });

  it("limits form changes to HR and validates before saving", async () => {
    const result = await saveForm({
      name: "",
      approvalMode: "approval",
      departmentIds: [],
      fields: [],
    });
    expect(requireRole).toHaveBeenCalledWith("hr_administrator", "organization_owner");
    expect(result).toEqual({ error: "Enter a form name." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves through form_save and maps database rules to friendly text", async () => {
    rpc.mockResolvedValueOnce({ data: formId, error: null });
    const draft = {
      name: "Equipment request",
      description: "",
      approvalMode: "record",
      departmentIds: [],
      fields: [{ label: "Reason", fieldType: "text", required: true, help: "", options: [] }],
    };
    expect(await saveForm(draft)).toEqual({ id: formId, success: "Form saved." });
    expect(rpc).toHaveBeenCalledWith(
      "form_save",
      expect.objectContaining({ p_org: org, p_user: "user-1" }),
    );

    rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "Answered questions cannot be removed" },
    });
    expect((await saveForm(draft)).error).toMatch(/Close it and duplicate it/);
  });

  it("saves record-only answers straight away without an approval", async () => {
    const insert = query({ data: { id: submissionId }, error: null });
    from
      .mockReturnValueOnce(query(publishedForm("record", [reason])))
      .mockReturnValueOnce(query({ data: { department_id: null } }))
      .mockReturnValueOnce(insert);
    const data = new FormData();
    data.set("formId", formId);
    data.set("answer.reason", " New laptop ");

    const result = await submitForm(data);
    expect(result).toEqual({ id: submissionId, success: "Saved to your record." });
    expect(insert.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "approved",
        record_only: true,
        values: { reason: "New laptop" },
      }),
    );
    expect(submitForApproval).not.toHaveBeenCalled();
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: "form.recorded" }));
  });

  it("requires attachments and rejects unsupported files before inserting", async () => {
    from
      .mockReturnValue(query({ data: { department_id: null } }))
      .mockReturnValueOnce(query(publishedForm("approval", [reason, receipt])));
    const data = new FormData();
    data.set("formId", formId);
    data.set("answer.reason", "Taxi");
    expect(await submitForm(data)).toEqual({ error: "Receipt is required." });

    from.mockReturnValueOnce(query(publishedForm("approval", [reason, receipt])));
    data.set("file.receipt", new File(["x"], "notes.txt", { type: "text/plain" }));
    expect(await submitForm(data)).toEqual({ error: "Receipt must be a PDF, JPG or PNG." });
    expect(upload).not.toHaveBeenCalled();
  });

  it("sends approval forms with readable answers and the attachment id", async () => {
    from
      .mockReturnValueOnce(query(publishedForm("approval", [reason, receipt])))
      .mockReturnValueOnce(query({ data: { department_id: null } }))
      .mockReturnValueOnce(query({ data: { id: submissionId }, error: null }))
      .mockReturnValue(query({ error: null }));
    upload.mockResolvedValue("file-1");
    const data = new FormData();
    data.set("formId", formId);
    data.set("answer.reason", "Taxi");
    data.set("file.receipt", new File(["%PDF"], "receipt.pdf", { type: "application/pdf" }));

    const result = await submitForm(data);
    expect(result.success).toBe("Submitted for approval. We’ll notify you when it’s decided.");
    expect(upload).toHaveBeenCalledWith(expect.objectContaining({ category: "form-attachments" }));
    expect(submitForApproval).toHaveBeenCalledWith(
      expect.objectContaining({
        requestType: "custom_form",
        sourceTable: "form_submissions",
        sourceId: submissionId,
        payload: {
          formName: "Equipment request",
          answers: [
            { label: "Reason", value: "Taxi" },
            { label: "Receipt", value: "receipt.pdf", fileId: "file-1" },
          ],
        },
      }),
    );
  });

  it("does not submit closed forms or forms for another department", async () => {
    const closed = publishedForm("record", [reason]);
    closed.data.status = "closed";
    from
      .mockReturnValueOnce(query(closed))
      .mockReturnValueOnce(query({ data: { department_id: null } }));
    const data = new FormData();
    data.set("formId", formId);
    expect(await submitForm(data)).toEqual({ error: "This form is no longer available." });

    const scoped = publishedForm("record", [reason]);
    scoped.data.department_ids = ["55555555-5555-4555-8555-555555555555"] as never;
    from
      .mockReturnValueOnce(query(scoped))
      .mockReturnValueOnce(query({ data: { department_id: null } }));
    expect(await submitForm(data)).toEqual({ error: "This form is no longer available." });
  });

  it("withdraws through form_withdraw and explains when it is too late", async () => {
    rpc.mockResolvedValueOnce({ error: null });
    expect(await withdrawSubmission(submissionId)).toEqual({
      success: "Request withdrawn. The approval was cancelled.",
    });
    expect(rpc).toHaveBeenCalledWith("form_withdraw", {
      p_org: org,
      p_employee: employeeId,
      p_submission: submissionId,
    });

    rpc.mockResolvedValueOnce({ error: { message: "Only pending requests can be withdrawn" } });
    expect(await withdrawSubmission(submissionId)).toEqual({
      error: "Only pending requests can be withdrawn.",
    });
    expect(await withdrawSubmission("nope")).toEqual({ error: "Invalid submission." });
  });
});
