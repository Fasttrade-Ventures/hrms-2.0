import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { learningAction } from "@/lib/learning/actions";
import { resolveNotificationHref } from "@/lib/notifications/links";

const { rpc, requireRole, readOrg, writeOrg } = vi.hoisted(() => ({
  rpc: vi.fn(),
  requireRole: vi.fn(),
  readOrg: vi.fn(),
  writeOrg: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/auth/session", () => ({ requireRole }));
vi.mock("@/lib/auth/organization-context", () => ({
  requireOrganizationId: readOrg,
  requireOrganizationIdForWrite: writeOrg,
}));
vi.mock("@/lib/entitlements", () => ({ hasModule: async () => true, requireModule: async () => undefined }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const lesson = "11111111-1111-4111-8111-111111111111";
const course = "22222222-2222-4222-8222-222222222222";
const person = "33333333-3333-4333-8333-333333333333";

describe("learningAction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireRole.mockResolvedValue({ user: { id: "user-1" }, membership: { organizationId: org } });
    readOrg.mockResolvedValue(org);
    writeOrg.mockResolvedValue(org);
    rpc.mockResolvedValue({ data: {}, error: null });
  });

  it("checks quiz answers without a billing write gate or page refresh", async () => {
    rpc.mockResolvedValueOnce({ data: { passed: false, correct: 1, total: 2 }, error: null });
    const result = await learningAction({ type: "check", lessonId: lesson, answers: [0, 1] });
    expect(result).toEqual({ passed: false, correct: 1, total: 2 });
    expect(requireRole).toHaveBeenCalledWith("employee");
    expect(readOrg).toHaveBeenCalled();
    expect(writeOrg).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("completes lessons through the database rules and reports course completion", async () => {
    rpc.mockResolvedValueOnce({ data: { courseComplete: true }, error: null });
    const command = { type: "complete", lessonId: lesson, answers: [1] } as const;
    const result = await learningAction(command);
    expect(rpc).toHaveBeenCalledWith("learning_action", {
      p_org: org,
      p_user: "user-1",
      p_command: command,
    });
    expect(result).toMatchObject({
      courseComplete: true,
      success: "Course complete. Your record is saved.",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/employee/learning");
  });

  it("limits reminders to managers and course changes to HR", async () => {
    await learningAction({ type: "remind", employeeId: person, courseId: course });
    expect(requireRole).toHaveBeenLastCalledWith("manager");
    await learningAction({ type: "assign", courseId: course, audience: "all", notify: true });
    expect(requireRole).toHaveBeenLastCalledWith("hr_administrator");
  });

  it("rejects unknown commands and malformed ids before any database call", async () => {
    expect((await learningAction({ type: "delete" } as never)).error).toBe(
      "Invalid learning action.",
    );
    expect((await learningAction({ type: "enrol", courseId: "1 or 1=1" })).error).toBe(
      "Invalid learning action.",
    );
    expect(
      (
        await learningAction({
          type: "assign",
          courseId: course,
          audience: "people",
          employeeIds: ["nope"],
          notify: true,
        })
      ).error,
    ).toBe("Invalid learning action.");
    expect(requireRole).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps database rules to friendly messages without leaking detail", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Already reminded today" } });
    expect(
      (await learningAction({ type: "remind", employeeId: person, courseId: course })).error,
    ).toBe("You’ve already sent a reminder for this course today.");
    rpc.mockResolvedValueOnce({ data: null, error: { message: "internal stack detail" } });
    expect((await learningAction({ type: "enrol", courseId: course })).error).toBe(
      "Could not save this change. Check the details and try again.",
    );
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects a request for another organisation", async () => {
    writeOrg.mockResolvedValueOnce("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    expect((await learningAction({ type: "enrol", courseId: course })).error).toBe(
      "Select your own organisation.",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("links learning notifications to the employee learning page", () => {
    const row = {
      id: "n1",
      template: "learning.reminder",
      payload: { portal: "employee" },
      status: "pending",
      createdAt: "2026-12-22T00:00:00Z",
    };
    expect(resolveNotificationHref(row, "employee")).toBe("/employee/learning");
  });
});
