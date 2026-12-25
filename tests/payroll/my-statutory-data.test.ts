import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/auth/organization-context", () => ({ requireOrganizationId: vi.fn() }));

import { inferCitizenshipFromIc } from "@hrms/domain";
import { createEmployeeSchema } from "@hrms/validation";

import { parseEmployeeProfileFormData } from "@/lib/employees/parse-profile-form";
import { electionDocumentGapsFor, statutoryGapsFor } from "@/lib/payroll/statutory-precheck";

describe("Malaysian statutory employee data", () => {
  it("infers citizen only from a 12-digit MyKad number", () => {
    expect(inferCitizenshipFromIc("900101-14-5678")).toBe("citizen");
    expect(inferCitizenshipFromIc("900101145678")).toBe("citizen");
    expect(inferCitizenshipFromIc("A12345678")).toBeNull();
    expect(inferCitizenshipFromIc(null)).toBeNull();
  });

  it("lists every missing field the payrun needs", () => {
    expect(statutoryGapsFor(null)).toHaveLength(3);
    expect(statutoryGapsFor({ date_of_birth: "1990-01-01", citizenship: "citizen", ic_number: "900101145678" })).toEqual([]);
    expect(
      statutoryGapsFor({ date_of_birth: null, citizenship: null, ic_number: "900101145678" }).map((gap) =>
        gap.split(" (")[0],
      ),
    ).toEqual(["Date of birth", "Citizenship status"]);
  });

  it("requires stored KWSP 17A and LINDUNG forms when those elections are used", () => {
    expect(
      electionDocumentGapsFor({ epfEmployeeRate: 13, lindungOptedOut: true, documentTypes: [] }),
    ).toEqual([
      "KWSP 17A (AHL) form for the higher EPF employee rate",
      "LINDUNG 24 Jam opt-out form",
    ]);
    expect(
      electionDocumentGapsFor({
        epfEmployeeRate: 13,
        lindungOptedOut: true,
        documentTypes: ["KWSP 17A (AHL)", "LINDUNG 24 Jam opt-out"],
      }),
    ).toEqual([]);
  });

  it("accepts a passport instead of an IC for foreign workers", () => {
    const foreign = { date_of_birth: "1994-01-20", citizenship: "foreign", ic_number: null };
    expect(statutoryGapsFor({ ...foreign, passport_number: "C1234567" })).toEqual([]);
    expect(statutoryGapsFor({ ...foreign, passport_number: null })).toHaveLength(1);
    expect(statutoryGapsFor({ date_of_birth: "1990-01-01", citizenship: "citizen", ic_number: null, passport_number: "A1" })).toHaveLength(1);
  });

  it("accepts citizenship, residency and disability on the employee schema", () => {
    const parsed = createEmployeeSchema.safeParse({
      fullName: "Ali",
      email: "ali@example.com",
      joinDate: "2026-01-01",
      citizenship: "pr",
      taxResident: false,
      isDisabled: true,
      dependents: [{ dependentType: "child", fullName: "Abu", isDisabled: true, inHigherEducation: true }],
    });
    expect(parsed.success).toBe(true);
    expect(
      createEmployeeSchema.safeParse({
        fullName: "Ali",
        email: "ali@example.com",
        joinDate: "2026-01-01",
        contractEndDate: "2028-06-30",
        firstScheduleManualWorker: true,
      }).success,
    ).toBe(true);
    expect(createEmployeeSchema.safeParse({ fullName: "Ali", email: "ali@example.com", joinDate: "2026-01-01", citizenship: "alien" }).success).toBe(false);
  });

  it("reads statutory fields from the HR form only when they were rendered", () => {
    const form = new FormData();
    form.set("fullName", "Ali");
    form.set("email", "ali@example.com");
    form.set("joinDate", "2026-01-01");
    form.set("citizenship", "foreign");
    form.set("taxResidentField", "1");
    form.set("isDisabledField", "1");
    form.set("isDisabled", "on");
    const parsed = parseEmployeeProfileFormData(form);
    if (!parsed.success) throw new Error(parsed.error);
    expect(parsed.data.citizenship).toBe("foreign");
    expect(parsed.data.taxResident).toBe(false);
    expect(parsed.data.isDisabled).toBe(true);

    form.delete("taxResidentField");
    form.delete("isDisabledField");
    const untouched = parseEmployeeProfileFormData(form);
    if (!untouched.success) throw new Error(untouched.error);
    expect(untouched.data.taxResident).toBeUndefined();
    expect(untouched.data.isDisabled).toBeUndefined();
  });
});
