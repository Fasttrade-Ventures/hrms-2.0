import { describe, expect, it } from "vitest";

import { eaMaternityEligibility, eaPaternityEligibility } from "./parental-leave";

describe("EA maternity and paternity eligibility", () => {
  it("allows paid maternity when the employee is female, has fewer than 5 surviving children, and meets the service tests", () => {
    expect(
      eaMaternityEligibility({
        gender: "female",
        survivingChildren: 2,
        joinDate: "2025-01-01",
        asOf: "2026-06-01",
      }),
    ).toEqual({ eligible: true, paid: true });
  });

  it("keeps maternity leave available but unpaid when the employee already has 5 surviving children", () => {
    const result = eaMaternityEligibility({
      gender: "female",
      survivingChildren: 5,
      joinDate: "2024-01-01",
      asOf: "2026-06-01",
    });
    expect(result.eligible).toBe(true);
    expect(result.paid).toBe(false);
  });

  it("rejects maternity leave for a male employee", () => {
    expect(
      eaMaternityEligibility({
        gender: "male",
        survivingChildren: 0,
        joinDate: "2024-01-01",
        asOf: "2026-06-01",
      }).eligible,
    ).toBe(false);
  });

  it("requires a married male with 12 months of service for paternity leave", () => {
    expect(
      eaPaternityEligibility({
        gender: "male",
        maritalStatus: "married",
        joinDate: "2025-06-01",
        asOf: "2026-06-01",
        priorConfinements: 0,
      }).eligible,
    ).toBe(true);
    expect(
      eaPaternityEligibility({
        gender: "male",
        maritalStatus: "single",
        joinDate: "2024-01-01",
        asOf: "2026-06-01",
        priorConfinements: 0,
      }).eligible,
    ).toBe(false);
    expect(
      eaPaternityEligibility({
        gender: "male",
        maritalStatus: "married",
        joinDate: "2025-07-02",
        asOf: "2026-06-01",
        priorConfinements: 0,
      }).eligible,
    ).toBe(false);
  });
});
