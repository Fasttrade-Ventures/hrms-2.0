export function payrollCompositionNames(country: "MY" | "AU"): string[] {
  if (country === "AU") return ["Gross", "PAYG", "Super (SG)", "Net"];
  return ["Gross", "EPF (EE)", "SOCSO (EE)", "EIS (EE)", "PCB"];
}
