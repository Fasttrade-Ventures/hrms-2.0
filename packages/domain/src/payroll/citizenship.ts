/** Malaysian statutory status: drives EPF Third Schedule part, EIS coverage and HRDF levy. */
export type Citizenship = "citizen" | "pr" | "foreign";

/**
 * Best-effort citizenship from an identity number: a 12-digit MyKad number means citizen. Permanent
 * residents hold the same format (MyPR), so HR must still confirm PR status. Anything else is unknown.
 */
export function inferCitizenshipFromIc(icNumber: string | null | undefined): Citizenship | null {
  const digits = (icNumber ?? "").replace(/\D/g, "");
  return /^\d{12}$/.test(digits) ? "citizen" : null;
}
