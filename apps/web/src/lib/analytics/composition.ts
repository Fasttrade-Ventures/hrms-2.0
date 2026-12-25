import { daysToHours } from "@hrms/domain";

export function payrollCompositionNames(country: "MY" | "AU"): string[] {
  if (country === "AU") return ["Gross", "PAYG", "Super (SG)", "Net"];
  return ["Gross", "EPF (EE)", "SOCSO (EE)", "EIS (EE)", "PCB"];
}

/** Australia shows leave in hours; Malaysia stays on days. */
export function leaveRemainingHint(
  remainingDays: number,
  country: "MY" | "AU",
  standardDayHours: number,
): string {
  if (country === "AU") return `${daysToHours(remainingDays, standardDayHours)} hours remaining`;
  return `${remainingDays} days remaining`;
}
