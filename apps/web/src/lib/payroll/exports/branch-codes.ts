import { createClient } from "@/lib/supabase/server";
import { requireOrganizationId } from "@/lib/auth/organization-context";


export async function resolveBranchEmployerCodes(branchId: string | null): Promise<{
  employerEpfNumber: string;
  employerSocsoCode: string;
  employerLhdnNumber: string;
}> {
  const defaults = {
    employerEpfNumber: process.env.DEFAULT_EPF_EMPLOYER_NUMBER ?? "",
    employerSocsoCode: process.env.DEFAULT_SOCSO_EMPLOYER_CODE ?? "",
    employerLhdnNumber: process.env.DEFAULT_LHDN_EMPLOYER_NUMBER ?? "",
  };
  if (!branchId) return defaults;

  const supabase = await createClient();
  const { data } = await supabase
    .from("branches")
    .select("epf_employer_number, socso_employer_code, lhdn_employer_number")
    .eq("id", branchId)
    .eq("organization_id", await requireOrganizationId())
    .maybeSingle();

  return {
    employerEpfNumber: data?.epf_employer_number ?? defaults.employerEpfNumber,
    employerSocsoCode: data?.socso_employer_code ?? defaults.employerSocsoCode,
    employerLhdnNumber: data?.lhdn_employer_number ?? defaults.employerLhdnNumber,
  };
}
