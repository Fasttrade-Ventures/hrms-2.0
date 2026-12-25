import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

vi.mock("@/lib/auth/session", () => ({
  requireRole: vi.fn(),
  requireRoleOrPermission: vi.fn(() => ({ user: { id: "user-1" } })),
}));

vi.mock("@/lib/entitlements", () => ({
  requireModule: vi.fn(),
}));

vi.mock("@/lib/hr/payroll", () => ({
  lockPayrun: vi.fn(),
}));

vi.mock("@/lib/payroll/generate", () => ({
  generateDraftPayrun: vi.fn(),
}));

vi.mock("@/lib/payroll/workflow", () => ({
  approvePayrun: vi.fn(),
  deletePayrun: vi.fn(),
  submitPayrunForReview: vi.fn(),
}));

import { redirect } from "next/navigation";

import { deletePayrunAction } from "@/app/(hr)/hr/payroll/actions";
import { deletePayrun } from "@/lib/payroll/workflow";

describe("deletePayrunAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to the payroll list after deleting", async () => {
    const formData = new FormData();
    formData.set("payrunId", "payrun-1");

    await expect(deletePayrunAction({}, formData)).rejects.toThrow("NEXT_REDIRECT");
    expect(deletePayrun).toHaveBeenCalledWith("payrun-1", "user-1");
    expect(redirect).toHaveBeenCalledWith("/hr/payroll");
  });

  it("returns the error and stays put when the delete fails", async () => {
    vi.mocked(deletePayrun).mockRejectedValueOnce(new Error("Locked payruns cannot be deleted."));
    const formData = new FormData();
    formData.set("payrunId", "payrun-1");

    await expect(deletePayrunAction({}, formData)).resolves.toEqual({
      error: "Locked payruns cannot be deleted.",
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});
