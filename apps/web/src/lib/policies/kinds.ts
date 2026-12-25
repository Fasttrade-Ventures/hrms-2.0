import type { OrganizationCountry } from "@hrms/domain";

export type PolicyKind = "policy" | "fair_work_information_statement";

export function policyKind(value: unknown): PolicyKind {
  return value === "fair_work_information_statement" ? "fair_work_information_statement" : "policy";
}

/** The Fair Work Information Statement is an Australian document. */
export function policyKindsForCountry(country: OrganizationCountry): PolicyKind[] {
  return country === "AU" ? ["policy", "fair_work_information_statement"] : ["policy"];
}

export function assertPolicyKindAllowed(kind: PolicyKind, country: OrganizationCountry): void {
  if (!policyKindsForCountry(country).includes(kind)) {
    throw new Error("The Fair Work Information Statement is only for Australian organizations.");
  }
}
