export type SelfServicePatch = {
  phone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
};

/** Payroll and statutory identifiers. Staff cannot write these on the self-service form. */
const HR_FIELDS = new Set<string>([
  "taxNumber",
  "tax_number",
  "hourlyRate",
  "hourly_rate",
  "bsb",
  "epfNumber",
  "epf_number",
  "socsoNumber",
  "socso_number",
  "eisNumber",
  "eis_number",
  "superFundName",
  "super_fund_name",
  "superUsi",
  "super_usi",
  "superMemberNumber",
  "super_member_number",
  "bankName",
  "bank_name",
  "bankAccountNumber",
  "bank_account_number",
]);

const LIMITS: Record<keyof SelfServicePatch, number> = {
  phone: 50,
  addressLine1: 200,
  addressLine2: 200,
  city: 100,
  state: 100,
  postcode: 20,
};

const LIMIT_MESSAGES: Record<keyof SelfServicePatch, string> = {
  phone: "Phone must be 50 characters or fewer.",
  addressLine1: "Address line 1 must be 200 characters or fewer.",
  addressLine2: "Address line 2 must be 200 characters or fewer.",
  city: "City must be 100 characters or fewer.",
  state: "State must be 100 characters or fewer.",
  postcode: "Postcode must be 20 characters or fewer.",
};

function blankToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** Copies phone and address only. Payroll identifiers throw before any field is returned. */
export function selfServicePatch(input: Record<string, string | null>): SelfServicePatch {
  for (const key of Object.keys(input)) {
    if (HR_FIELDS.has(key)) {
      throw new Error("That field is updated by HR.");
    }
  }

  const patch: SelfServicePatch = {
    phone: blankToNull(input.phone),
    addressLine1: blankToNull(input.addressLine1),
    addressLine2: blankToNull(input.addressLine2),
    city: blankToNull(input.city),
    state: blankToNull(input.state),
    postcode: blankToNull(input.postcode),
  };

  for (const key of Object.keys(LIMITS) as Array<keyof SelfServicePatch>) {
    const value = patch[key];
    const limit = LIMITS[key];
    if (value !== null && limit !== undefined && value.length > limit) {
      throw new Error(LIMIT_MESSAGES[key]);
    }
  }

  return patch;
}
