import { describe, expect, it } from "vitest";

import { assertPolicyKindAllowed, policyKind, policyKindsForCountry } from "@/lib/policies/kinds";

describe("policy kinds by country", () => {
  it("offers the Fair Work Information Statement to Australian organizations only", () => {
    expect(policyKindsForCountry("AU")).toEqual([
      "policy",
      "fair_work_information_statement",
      "casual_employment_information_statement",
    ]);
    expect(policyKindsForCountry("MY")).toEqual(["policy"]);
  });

  it("rejects a Fair Work Information Statement for a Malaysian organization", () => {
    expect(() => assertPolicyKindAllowed("fair_work_information_statement", "MY")).toThrow(
      "Fair Work information statements are only for Australian organizations.",
    );
    expect(() => assertPolicyKindAllowed("fair_work_information_statement", "AU")).not.toThrow();
    expect(() => assertPolicyKindAllowed("policy", "MY")).not.toThrow();
  });

  it("reads anything unknown as a plain policy", () => {
    expect(policyKind("fair_work_information_statement")).toBe("fair_work_information_statement");
    expect(policyKind("something_else")).toBe("policy");
  });
});
