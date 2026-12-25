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
  const supabase = await createClient();
  const organizationId = await requireOrganizationId();

  if (!branchId) {
    const { data: branches } = await supabase
      .from("branches")
      .select("epf_employer_number, socso_employer_code, lhdn_employer_number")
      .eq("organization_id", organizationId);
    const unique = (values: Array<string | null | undefined>) => [
      ...new Set(values.map((value) => (value ?? "").trim()).filter(Boolean)),
    ];
    const epf = unique((branches ?? []).map((branch) => branch.epf_employer_number));
    const socso = unique((branches ?? []).map((branch) => branch.socso_employer_code));
    const lhdn = unique((branches ?? []).map((branch) => branch.lhdn_employer_number));
    if (epf.length > 1 || socso.length > 1 || lhdn.length > 1) {
      throw new Error(
        "Branches have different EPF, SOCSO or LHDN employer numbers. Export statutory files per branch.",
      );
    }
    return {
      employerEpfNumber: epf[0] ?? defaults.employerEpfNumber,
      employerSocsoCode: socso[0] ?? defaults.employerSocsoCode,
      employerLhdnNumber: lhdn[0] ?? defaults.employerLhdnNumber,
    };
  }

  const { data } = await supabase
    .from("branches")
    .select("epf_employer_number, socso_employer_code, lhdn_employer_number")
    .eq("id", branchId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  return {
    employerEpfNumber: data?.epf_employer_number ?? defaults.employerEpfNumber,
    employerSocsoCode: data?.socso_employer_code ?? defaults.employerSocsoCode,
    employerLhdnNumber: data?.lhdn_employer_number ?? defaults.employerLhdnNumber,
  };
}
