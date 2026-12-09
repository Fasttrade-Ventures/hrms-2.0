import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/employee/leave", () => ({
  requireEmployeeContext: vi.fn(),
}));

import { revalidatePath } from "next/cache";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { createClient } from "@/lib/supabase/server";
import { postRecognitionAction } from "@/app/(employee)/employee/dashboard/actions";

const authorId = "11111111-1111-4111-8111-111111111111";
const peerId = "22222222-2222-4222-8222-222222222222";
const reportId = "33333333-3333-4333-8333-333333333333";
const orgId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("postRecognitionAction", () => {
  const inserted: Array<Record<string, string>> = [];

  beforeEach(() => {
    inserted.length = 0;
    vi.clearAllMocks();
    vi.mocked(requireEmployeeContext).mockResolvedValue({
      session: { user: { id: "user-1" } } as never,
      employeeId: authorId,
      organizationId: orgId,
    });
  });

  function mockRecipient(
    recipient: { id: string; manager_employee_id: string | null; status: string } | null,
  ) {
    vi.mocked(createClient).mockResolvedValue({
      from: (table: string) => {
        if (table === "employees") {
          const builder = {
            select: () => builder,
            eq: () => builder,
            maybeSingle: async () => ({ data: recipient, error: null }),
          };
          return builder;
        }
        if (table === "recognitions") {
          return {
            insert: async (row: Record<string, string>) => {
              inserted.push(row);
              return { error: null };
            },
          };
        }
        throw new Error(`unexpected table ${table}`);
      },
    } as never);
  }

  it("stores a peer note and a manager note from the signed-in employee", async () => {
    mockRecipient({ id: peerId, manager_employee_id: reportId, status: "active" });
    const peer = await postRecognitionAction(
      {},
      form({
        toEmployeeId: peerId,
        body: "  Covered the close.  ",
      }),
    );
    expect(peer).toEqual({ success: "Sent. It is on their home now." });
    expect(inserted[0]).toMatchObject({
      organization_id: orgId,
      from_employee_id: authorId,
      to_employee_id: peerId,
      kind: "peer",
      body: "Covered the close.",
    });

    mockRecipient({ id: reportId, manager_employee_id: authorId, status: "active" });
    const manager = await postRecognitionAction(
      {},
      form({
        toEmployeeId: reportId,
        body: "Shipped the roster.",
      }),
    );
    expect(manager.success).toBe("Sent. It is on their home now.");
    expect(inserted[1]).toMatchObject({
      from_employee_id: authorId,
      to_employee_id: reportId,
      kind: "manager",
      body: "Shipped the roster.",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/employee/dashboard");
  });

  it("rejects a self note, a blank note, and someone outside the organisation", async () => {
    mockRecipient({ id: authorId, manager_employee_id: null, status: "active" });
    const self = await postRecognitionAction({}, form({ toEmployeeId: authorId, body: "Thanks" }));
    expect(self.error).toBe("You cannot recognize yourself.");

    mockRecipient({ id: peerId, manager_employee_id: null, status: "active" });
    const blank = await postRecognitionAction({}, form({ toEmployeeId: peerId, body: " " }));
    expect(blank.error).toBe("Recognition note is required.");

    mockRecipient(null);
    const missing = await postRecognitionAction(
      {},
      form({ toEmployeeId: peerId, body: "Nice work" }),
    );
    expect(missing.error).toBe("Choose someone in your organisation.");

    mockRecipient({ id: peerId, manager_employee_id: null, status: "terminated" });
    const gone = await postRecognitionAction({}, form({ toEmployeeId: peerId, body: "Nice work" }));
    expect(gone.error).toBe("Choose someone in your organisation.");

    expect(inserted).toHaveLength(0);
  });
});
