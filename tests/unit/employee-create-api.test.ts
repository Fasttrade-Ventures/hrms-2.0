import { beforeEach, describe, expect, it, vi } from "vitest";

import { hasApiScope } from "../../apps/web/src/lib/api/auth";
import { createEmployeeRecord } from "../../apps/web/src/lib/employees/create-employee";
import {
  EMPLOYEE_API_FIELDS,
  EmployeeApiValidationError,
  createEmployeeFromApi,
  employeeApiErrorStatus,
} from "../../apps/web/src/lib/api/employee-create";

vi.mock("../../apps/web/src/lib/employees/create-employee", () => ({
  createEmployeeRecord: vi.fn(),
}));

describe("create employee API", () => {
  beforeEach(() => {
    vi.mocked(createEmployeeRecord).mockReset();
  });

  it("creates the employee as an API caller with no login and no email", async () => {
    vi.mocked(createEmployeeRecord).mockResolvedValue({
      employeeId: "emp-1",
      employeeNumber: "E001",
      activationEmailSent: false,
    });

    const result = await createEmployeeFromApi("org-1", {
      fullName: "  Aina Sofea  ",
      email: " Aina@Example.com ",
      joinDate: "2026-12-01",
    });

    expect(result.employeeId).toBe("emp-1");
    expect(createEmployeeRecord).toHaveBeenCalledTimes(1);
    const [input, actorUserId, options] = vi.mocked(createEmployeeRecord).mock.calls[0];
    expect(actorUserId).toBeNull();
    expect(options).toEqual({ organizationId: "org-1", source: "api" });
    expect(input).toMatchObject({
      fullName: "Aina Sofea",
      email: "aina@example.com",
      portalRole: "employee",
      sendActivationEmail: false,
    });
  });

  it("rejects a name that is only spaces", async () => {
    await expect(
      createEmployeeFromApi("org-1", { fullName: "   ", email: "a@example.com", joinDate: "2026-12-01" }),
    ).rejects.toThrow(/fullName/);
    expect(createEmployeeRecord).not.toHaveBeenCalled();
  });

  it("needs the employees:write scope, not just read", () => {
    expect(hasApiScope(["employees:write"], "employees:write")).toBe(true);
    expect(hasApiScope(["employees:read"], "employees:write")).toBe(false);
    expect(hasApiScope(["staff:self", "attendance:clock"], "employees:write")).toBe(false);
  });

  it("rejects a missing required field before touching the database", async () => {
    await expect(
      createEmployeeFromApi("org-1", { fullName: "Aina Sofea", email: "aina@example.com" }),
    ).rejects.toBeInstanceOf(EmployeeApiValidationError);
  });

  it("refuses fields that would widen access", async () => {
    const base = { fullName: "A", email: "a@example.com", joinDate: "2026-12-01" };
    for (const field of ["portalRole", "managerEmployeeId", "branchId", "departmentId", "allowedLeaveTypeIds"]) {
      await expect(createEmployeeFromApi("org-1", { ...base, [field]: "x" })).rejects.toThrow(
        new RegExp(`${field}: not accepted`),
      );
    }
  });

  it("never lists the access-widening fields as allowed", () => {
    for (const field of ["portalRole", "managerEmployeeId", "branchId", "departmentId", "shiftId", "payGroupId", "positionId"]) {
      expect(EMPLOYEE_API_FIELDS).not.toContain(field);
    }
  });

  it("rejects a bad join date and a bad email", async () => {
    await expect(
      createEmployeeFromApi("org-1", { fullName: "A", email: "a@example.com", joinDate: "TBD" }),
    ).rejects.toThrow(/joinDate/);
    await expect(
      createEmployeeFromApi("org-1", { fullName: "A", email: "not-an-email", joinDate: "2026-12-01" }),
    ).rejects.toThrow(/email/);
  });

  it("maps failures to HTTP statuses", () => {
    expect(employeeApiErrorStatus(new EmployeeApiValidationError("joinDate: bad"))).toBe(400);
    expect(
      employeeApiErrorStatus(new Error("An employee with this email or employee number already exists.")),
    ).toBe(409);
    expect(
      employeeApiErrorStatus(new Error('duplicate key value violates unique constraint "employees_organization_id_email_key"')),
    ).toBe(409);
    expect(employeeApiErrorStatus(new Error("This organization is licensed for 10 active employees."))).toBe(403);
    expect(employeeApiErrorStatus(new Error("Subscription inactive."))).toBe(403);
    expect(employeeApiErrorStatus(new Error("boom"))).toBe(500);
  });
});
