export type PayslipEmployerDetails = {
  companyName: string | null;
  companyAddress: string | null;
  employerEpfNumber: string | null;
  employerSocsoCode: string | null;
  employerLhdnNumber: string | null;
  employerHrdfNumber: string | null;
};

type OrgRow = { name?: string | null; company_address?: string | null } | null;
type BranchRow = {
  address?: string | null;
  epf_employer_number?: string | null;
  socso_employer_code?: string | null;
  lhdn_employer_number?: string | null;
  hrdf_registration_number?: string | null;
} | null;

export function payslipEmployerDetails(org: OrgRow, branch: BranchRow): PayslipEmployerDetails {
  return {
    companyName: org?.name ?? null,
    companyAddress: (branch?.address || org?.company_address || "").trim() || null,
    employerEpfNumber: branch?.epf_employer_number ?? null,
    employerSocsoCode: branch?.socso_employer_code ?? null,
    employerLhdnNumber: branch?.lhdn_employer_number ?? null,
    employerHrdfNumber: branch?.hrdf_registration_number ?? null,
  };
}
