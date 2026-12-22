/** Pure rules for employee self-service. No I/O. */

export const CORRECTION_TYPES = ["full_name", "ic_number", "other"] as const;
export type CorrectionType = (typeof CORRECTION_TYPES)[number];

export const CORRECTION_LABELS: Record<CorrectionType, string> = {
  full_name: "Full name",
  ic_number: "IC number",
  other: "Other",
};

export const CORRECTION_STATUSES = ["pending", "approved", "rejected", "withdrawn"] as const;
export type CorrectionStatus = (typeof CORRECTION_STATUSES)[number];

export const DEPENDENT_TYPES = ["spouse", "child"] as const;
export type DependentType = (typeof DEPENDENT_TYPES)[number];

export function isCorrectionType(value: string): value is CorrectionType {
  return (CORRECTION_TYPES as readonly string[]).includes(value);
}

export function isDependentType(value: string): value is DependentType {
  return (DEPENDENT_TYPES as readonly string[]).includes(value);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Accepts 12 digits or the dashed form. Always returns YYMMDD-PB-NNNN. */
export function normalizeIcNumber(value: string): string {
  const digits = value.replace(/[\s-]/g, "");
  if (!/^\d{12}$/.test(digits)) {
    throw new Error("IC number must be 12 digits, for example 880411-10-5234.");
  }
  return `${digits.slice(0, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`;
}

export function validateCorrectionRequest(input: {
  type: string;
  requestedValue: string;
  note: string;
}): { requestedValue: string; note: string } {
  if (!isCorrectionType(input.type)) throw new Error("Choose what needs fixing.");
  const note = input.note.trim();
  if (note.length > 1000) throw new Error("Note must be 1000 characters or fewer.");

  if (input.type === "full_name") {
    const requestedValue = input.requestedValue.trim();
    if (requestedValue.length < 2) throw new Error("Enter the full name as it should read.");
    if (requestedValue.length > 150) throw new Error("Full name must be 150 characters or fewer.");
    return { requestedValue, note };
  }

  if (input.type === "ic_number") {
    return { requestedValue: normalizeIcNumber(input.requestedValue), note };
  }

  if (note.length < 10) throw new Error("Tell HR what needs correcting (at least 10 characters).");
  const requestedValue = input.requestedValue.trim();
  if (requestedValue.length > 300)
    throw new Error("Corrected value must be 300 characters or fewer.");
  return { requestedValue, note };
}

/** Only an open request can be withdrawn or reviewed. */
export function isOpenCorrection(status: string): boolean {
  return status === "pending";
}

export function validateReviewDecision(input: { decision: string; reviewNote: string }): {
  decision: "approved" | "rejected";
  reviewNote: string;
} {
  const reviewNote = input.reviewNote.trim();
  if (reviewNote.length > 1000) throw new Error("Note must be 1000 characters or fewer.");
  if (input.decision === "approved") return { decision: "approved", reviewNote };
  if (input.decision === "rejected") {
    if (reviewNote.length < 5) throw new Error("Give the employee a short reason for rejecting.");
    return { decision: "rejected", reviewNote };
  }
  throw new Error("Choose approve or reject.");
}

const PHONE = /^[+0-9 ()-]{6,30}$/;

export function validateEmergencyContact(input: {
  name: string;
  relationship: string;
  phone: string;
}): { name: string; relationship: string | null; phone: string } {
  const name = input.name.trim();
  if (!name) throw new Error("Enter the contact's name.");
  if (name.length > 120) throw new Error("Name must be 120 characters or fewer.");

  const relationship = input.relationship.trim();
  if (relationship.length > 60) throw new Error("Relationship must be 60 characters or fewer.");

  const phone = input.phone.trim();
  if (!PHONE.test(phone) || phone.replace(/\D/g, "").length < 6) {
    throw new Error("Enter a phone number with digits, for example +60 12-345 6789.");
  }

  return { name, relationship: relationship || null, phone };
}

export function validateDependent(input: {
  type: string;
  name: string;
  ic: string;
  dateOfBirth: string;
  today: string;
}): { type: DependentType; name: string; ic: string | null; dateOfBirth: string | null } {
  if (!isDependentType(input.type)) throw new Error("Choose spouse or child.");

  const name = input.name.trim();
  if (!name) throw new Error("Enter the dependent's full name.");
  if (name.length > 150) throw new Error("Name must be 150 characters or fewer.");

  const ic = input.ic.trim() ? normalizeIcNumber(input.ic) : null;

  const dateOfBirth = input.dateOfBirth.trim();
  if (dateOfBirth) {
    if (
      !ISO_DATE.test(dateOfBirth) ||
      Number.isNaN(new Date(`${dateOfBirth}T00:00:00Z`).getTime())
    ) {
      throw new Error("Date of birth is not a valid date.");
    }
    if (dateOfBirth > input.today) throw new Error("Date of birth cannot be in the future.");
  }

  return { type: input.type, name, ic, dateOfBirth: dateOfBirth || null };
}
