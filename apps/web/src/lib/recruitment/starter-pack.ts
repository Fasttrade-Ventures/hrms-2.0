import type { AuStarterPackInput } from "@hrms/validation";

/** Maps a validated starter pack onto `employee_profiles` columns. The candidate does not set the rate. */
export function copyStarterPack(pack: AuStarterPackInput) {
  return {
    employment_basis: pack.employmentBasis,
    tax_number: pack.taxNumber,
    tax_free_threshold: pack.taxFreeThreshold,
    study_loan: pack.studyLoan,
    bsb: pack.bsb,
    bank_account_number: pack.bankAccountNumber,
    super_fund_name: pack.superFundName,
    super_usi: pack.superUsi,
    super_member_number: pack.superMemberNumber,
  };
}
