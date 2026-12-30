import { beforeEach, describe, expect, it, vi } from "vitest";

const tables = vi.hoisted(() => ({ rows: {} as Record<string, Record<string, unknown>[]> }));
const queueNotice = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth/organization-context", () => ({
  requireOrganizationId: async () => "org-1",
}));
vi.mock("@/lib/auth/session", () => {
  const redirect = async () => {
    throw new Error("NEXT_REDIRECT");
  };
  return { requireRole: redirect, requireRoleOrPermission: redirect };
});
vi.mock("@/lib/hr/document-notification-queue", () => ({
  queueDocumentComplianceNotice: queueNotice,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const rows = tables.rows[table] ?? [];
      const query = {
        select: () => query,
        eq: () => query,
        contains: () => query,
        order: () => query,
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve: (value: unknown) => unknown) => resolve({ data: rows, error: null }),
      };
      return query;
    },
  }),
}));

import { queueDocumentComplianceNotifications } from "@/lib/hr/document-notifications";

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function document(expiresAt: string | null, deletedAt: string | null = null) {
  return { document_type: "Passport", expires_at: expiresAt, file_objects: { deleted_at: deletedAt } };
}

const upload = { employeeId: "emp-1", documentType: "Passport" };

// The signed-in user here is a plain employee: every HR role check redirects.
describe("queueDocumentComplianceNotifications for an employee's own upload", () => {
  beforeEach(() => {
    queueNotice.mockClear();
    tables.rows = {
      employees: [{ full_name: "Aina", email: "aina@example.com" }],
      required_documents: [{ name: "Passport", requires_expiry: true, warning_days: 30 }],
      organization_memberships: [{ user_id: "user-1" }],
    };
  });

  it("finishes without redirecting when the document is valid", async () => {
    tables.rows.employee_documents = [document(daysFromNow(400))];
    await expect(queueDocumentComplianceNotifications(upload)).resolves.toBeUndefined();
    expect(queueNotice).not.toHaveBeenCalled();
  });

  it("notifies the employee and HR when the document expires soon", async () => {
    tables.rows.employee_documents = [document(daysFromNow(10))];
    await queueDocumentComplianceNotifications(upload);
    expect(queueNotice.mock.calls.map(([notice]) => notice.audience)).toEqual(["employee", "hr"]);
    expect(queueNotice.mock.calls[0]![0].payload).toMatchObject({
      status: "expiring",
      expiresAt: daysFromNow(10),
    });
  });

  it("ignores documents whose file was deleted", async () => {
    tables.rows.employee_documents = [
      document(daysFromNow(400), "2026-01-01T00:00:00Z"),
      document(daysFromNow(10)),
    ];
    await queueDocumentComplianceNotifications(upload);
    expect(queueNotice.mock.calls[0]![0].payload).toMatchObject({ status: "expiring" });
  });
});
