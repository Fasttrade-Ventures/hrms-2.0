import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({
  rows: {} as Record<string, Record<string, unknown>[]>,
  updates: [] as Record<string, unknown>[],
}));
const storage = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      const rows = db.rows[table] ?? [];
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        update: (values: Record<string, unknown>) => {
          db.updates.push(values);
          return query;
        },
        single: async () => ({ data: rows[0], error: null }),
        then: (resolve: (value: unknown) => unknown) => resolve({ data: rows, error: null }),
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/employee/leave", () => ({
  requireEmployeeContext: async () => ({
    employeeId: "11111111-1111-4111-8111-111111111111",
    organizationId: "org-1",
    session: { user: { id: "user-1" } },
  }),
}));
vi.mock("@/lib/entitlements", () => ({ requireModule: async () => undefined }));
vi.mock("@/lib/audit/log-document-event", () => ({ logDocumentEvent: vi.fn() }));
vi.mock("@/lib/hr/document-notifications", () => ({
  queueDocumentComplianceNotifications: vi.fn(),
}));
vi.mock("@/lib/files/storage", () => ({
  assertDocumentUpload: () => undefined,
  uploadOrganizationFile: storage.upload,
  hardDeleteOrganizationFile: storage.remove,
}));

import { uploadMyDocumentAction } from "@/app/(employee)/employee/documents/actions";
import { EmployeeDocumentsView } from "@/components/employee/employee-documents-view";
import { getMyDocumentComplianceSummary, listMyDocuments } from "@/lib/employee/documents";

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function contract(expiresAt: string | null): Row {
  return {
    id: "doc-1",
    document_type: "Employment contract",
    file_id: "old-file",
    folder_id: "contracts-folder",
    expires_at: expiresAt,
    created_at: "2026-01-01T00:00:00Z",
    file_objects: { file_name: "contract.pdf", deleted_at: null },
    document_folders: null,
  };
}

function upload(expiresAt: string) {
  const data = new FormData();
  data.set("documentType", "Employment contract");
  data.set("expiresAt", expiresAt);
  data.set("file", new File(["renewed"], "renewed.pdf", { type: "application/pdf" }));
  return uploadMyDocumentAction({}, data);
}

beforeEach(() => {
  storage.upload.mockReset().mockResolvedValue("new-file");
  storage.remove.mockReset();
  db.updates = [];
  db.rows = {
    required_documents: [
      { id: "contract", name: "Employment contract", requires_expiry: true, warning_days: 30 },
      { id: "passport", name: "Passport", requires_expiry: true, warning_days: 60 },
    ],
    employee_documents: [contract(daysFromNow(0))],
  };
});

describe("document renewal", () => {
  it("offers an expiring document after missing ones without counting it as missing", async () => {
    const summary = await getMyDocumentComplianceSummary();
    expect(summary).toMatchObject({ total: 2, missing: 1, expiring: 1 });
    expect(summary.uploadableTypes).toMatchObject([
      { name: "Passport", status: "missing", expiresAt: null },
      { name: "Employment contract", status: "expiring", expiresAt: daysFromNow(0) },
    ]);
  });

  it("replaces an expiring document and keeps it in its folder", async () => {
    expect(await upload(daysFromNow(365))).toEqual({ success: "Document replaced." });
    expect(db.updates).toEqual([
      { file_id: "new-file", expires_at: daysFromNow(365), document_type: "Employment contract" },
    ]);
    expect(storage.remove).toHaveBeenCalledWith("old-file");
  });

  it.each([0, -1])("rejects a renewal date %i days from the current expiry", async (days) => {
    expect((await upload(daysFromNow(days))).error).toMatch(/^The new expiry date must be after /);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("rejects replacing a valid document before storing the file", async () => {
    db.rows.employee_documents = [contract(daysFromNow(200))];
    expect((await upload(daysFromNow(365))).error).toMatch(/still valid/);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("shows a dropdown option for every required document row", async () => {
    const html = renderToStaticMarkup(
      createElement(EmployeeDocumentsView, {
        documents: await listMyDocuments(),
        summary: await getMyDocumentComplianceSummary(),
      }),
    );
    const names = (pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1]);
    const rows = names(/class="wp-task".*?<b>(.*?)<\/b>/g);
    expect(rows).toEqual(["Passport", "Employment contract"]);
    expect(names(/<option[^>]*>(.*?)<\/option>/g)).toEqual(expect.arrayContaining(rows));
  });
});
