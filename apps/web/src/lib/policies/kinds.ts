import type { OrganizationCountry } from "@hrms/domain";

export type PolicyKind =
  | "policy"
  | "fair_work_information_statement"
  | "casual_employment_information_statement";

export function policyKind(value: unknown): PolicyKind {
  if (value === "fair_work_information_statement") return "fair_work_information_statement";
  if (value === "casual_employment_information_statement") {
    return "casual_employment_information_statement";
  }
  return "policy";
}

/** Fair Work statements are Australian documents. */
export function policyKindsForCountry(country: OrganizationCountry): PolicyKind[] {
  return country === "AU"
    ? ["policy", "fair_work_information_statement", "casual_employment_information_statement"]
    : ["policy"];
}

export function assertPolicyKindAllowed(kind: PolicyKind, country: OrganizationCountry): void {
  if (!policyKindsForCountry(country).includes(kind)) {
    throw new Error("Fair Work information statements are only for Australian organizations.");
  }
}
