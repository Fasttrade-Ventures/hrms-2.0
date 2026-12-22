import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { checkInAction } from "@/lib/performance/check-in-actions";

const { rpc, requireRole, requireModule, organization } = vi.hoisted(() => ({
  rpc: vi.fn(),
  requireRole: vi.fn(),
  requireModule: vi.fn(),
  organization: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/auth/session", () => ({ requireRole }));
vi.mock("@/lib/entitlements", () => ({ requireModule }));
vi.mock("@/lib/auth/organization-context", () => ({ requireOrganizationIdForWrite: organization }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const employee = "11111111-1111-4111-8111-111111111111";

const save = {
  type: "save",
  submit: true,
  start: "2026-12-09",
  due: "2026-12-22",
  questions: ["What went well?"],
  answers: ["Covered the close"],
  mood: "Good",
  workload: "Balanced",
  support: false,
} as const;

describe("checkInAction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireRole.mockResolvedValue({
      user: { id: "user-1" },
      membership: { organizationId: org, employeeId: employee },
    });
    organization.mockResolvedValue(org);
    rpc.mockResolvedValue({ error: null });
  });

  it("lets employees submit their own check-in through the database rules", async () => {
    expect(await checkInAction({ ...save })).toEqual({});
    expect(requireRole).toHaveBeenCalledWith("employee");
    expect(rpc).toHaveBeenCalledWith("performance_cycle_action", {
      p_org: org,
      p_user: "user-1",
      p_command: save,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/employee/performance");
  });

  it("limits settings changes to HR", async () => {
    await checkInAction({
      type: "settings",
      settings: { enabled: true, frequency: "weekly", reminderDays: 1, questions: ["Q"] },
    });
    expect(requireRole).toHaveBeenCalledWith("hr_administrator");
  });

  it("rejects unknown commands before any database call", async () => {
    const result = await checkInAction({ type: "delete" } as never);
    expect(result.error).toBe("Invalid check-in action.");
    expect(requireRole).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps stale forms to a refresh message without exposing database detail", async () => {
    rpc.mockResolvedValueOnce({ error: { message: "Check-in changed. Refresh and try again." } });
    expect(await checkInAction({ ...save })).toEqual({
      error: "Check-in changed. Refresh and try again.",
    });

    rpc.mockResolvedValueOnce({ error: { message: "internal stack detail" } });
    expect(await checkInAction({ ...save })).toEqual({
      error: "Could not save this change. Check the details and try again.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects a request for another organisation", async () => {
    organization.mockResolvedValueOnce("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    expect((await checkInAction({ ...save })).error).toBe("Select your own organisation.");
    expect(rpc).not.toHaveBeenCalled();
  });
});
