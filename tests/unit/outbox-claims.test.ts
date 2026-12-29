import { expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>>, sent: [] as string[] }));

vi.mock("@hrms/platform", () => ({
  sendDocumentComplianceEmail: vi.fn(async (input: { documentType: string }) => {
    state.sent.push(input.documentType);
    return { sent: true };
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: {
      admin: { getUserById: async () => ({ data: { user: { email: "a@example.com" } } }) },
    },
    from() {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let patch: Record<string, unknown> | undefined;
      const query = {
        select: () => query,
        order: () => query,
        limit: () => query,
        or: () => query,
        update(values: Record<string, unknown>) {
          patch = values;
          return query;
        },
        eq(column: string, value: unknown) {
          filters.push((row) => row[column] === value);
          return query;
        },
        is(column: string, value: unknown) {
          filters.push((row) => (row[column] ?? null) === value);
          return query;
        },
        then(resolve: (result: unknown) => void) {
          const matched = state.rows.filter((row) => filters.every((filter) => filter(row)));
          if (patch) for (const row of matched) Object.assign(row, patch);
          resolve({ data: matched.map((row) => ({ ...row })), error: null });
        },
      };
      return query;
    },
  }),
}));

import { processNotificationOutbox } from "@/lib/notifications/process-outbox";

it("sends each email once when several jobs process the outbox together", async () => {
  state.rows = Array.from({ length: 10 }, (_, i) => ({
    id: `n${i}`,
    recipient_user_id: "u1",
    channel: "email",
    status: "pending",
    template: "document_compliance_hr",
    payload: { documentType: `doc-${i}` },
    claimed_at: null,
  }));

  const results = await Promise.all([1, 2, 3, 4].map(() => processNotificationOutbox()));

  expect([...state.sent].sort()).toEqual(state.rows.map((_, i) => `doc-${i}`));
  expect(results.reduce((sum, result) => sum + result.sent, 0)).toBe(10);
  expect(state.rows.every((row) => row.status === "sent")).toBe(true);
});
