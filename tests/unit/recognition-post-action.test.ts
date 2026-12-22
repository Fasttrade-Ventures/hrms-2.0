import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { recognitionAction } from "@/lib/recognition/actions";
import { resolveNotificationHref } from "@/lib/notifications/links";
import type { RecognitionCommand } from "@/lib/recognition/types";

const { rpc, requireRole, organization } = vi.hoisted(() => ({
  rpc: vi.fn(),
  requireRole: vi.fn(),
  organization: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/auth/session", () => ({ requireRole }));
vi.mock("@/lib/auth/organization-context", () => ({ requireOrganizationIdForWrite: organization }));

const sender = "11111111-1111-4111-8111-111111111111";
const peer = "22222222-2222-4222-8222-222222222222";
const report = "33333333-3333-4333-8333-333333333333";
const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const note = {
  type: "send",
  to: [peer, report],
  badgeId: org,
  body: " Covered the close. ",
  isPublic: false,
} as const;
const send = { ...note, to: [...note.to] };

describe("recognitionAction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireRole.mockResolvedValue({
      user: { id: "user-1" },
      membership: { organizationId: org, employeeId: sender },
    });
    organization.mockResolvedValue(org);
    rpc.mockResolvedValue({ error: null });
  });

  it("uses the signed-in user for one atomic group send; the database determines manager status", async () => {
    expect((await recognitionAction(send)).success).toBeTruthy();
    expect(requireRole).toHaveBeenCalledWith("employee", "manager");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("send_recognition", {
      p_org: org,
      p_user: "user-1",
      p_to: [peer, report],
      p_body: "Covered the close.",
      p_public: false,
      p_badge: org,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/employee/dashboard");
  });

  it("rejects invalid recipients, notes, visibility and badges before writing", async () => {
    for (const overrides of [
      { to: [] },
      { to: [sender] },
      { to: [peer, peer] },
      { to: Array(21).fill(peer) },
      { body: " " },
      { body: "x".repeat(501) },
      { isPublic: "false" },
      { badgeId: "" },
    ]) {
      expect(
        (await recognitionAction({ ...send, ...overrides } as RecognitionCommand)).error,
      ).toBeTruthy();
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects mismatched organisations and does not disclose database errors", async () => {
    organization.mockResolvedValueOnce("another");
    expect((await recognitionAction(send)).error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ error: { message: "internal details" } });
    expect((await recognitionAction(send)).error).toMatch(/Could not send/);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("requires HR privileges to moderate and rejects unknown report reasons", async () => {
    expect(
      (await recognitionAction({ type: "report", id: peer, reason: "other" })).error,
    ).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
    await recognitionAction({ type: "moderate", id: peer, remove: true });
    expect(requireRole).toHaveBeenLastCalledWith("organization_owner", "hr_administrator");
    expect(rpc).toHaveBeenCalledWith(
      "act_on_recognition",
      expect.objectContaining({ p_action: "remove", p_post: peer }),
    );
  });

  it("opens a received note in the recipient's portal", () => {
    for (const portal of ["employee", "manager"] as const) {
      expect(
        resolveNotificationHref(
          {
            id: peer,
            createdAt: "",
            status: "pending",
            template: "recognition.received",
            payload: { postId: report },
          },
          portal,
        ),
      ).toBe(`/${portal}/recognition?tab=received&note=${report}`);
    }
  });
});
