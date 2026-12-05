import type { OrganizationCountry } from "@hrms/domain";

/** Xero Payroll AU and MYOB AccountRight are Australian connections. */
export function showAuAccountingSettings(country: OrganizationCountry): boolean {
  return country === "AU";
}
