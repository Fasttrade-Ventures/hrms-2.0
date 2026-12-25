import { computeTp1AnnualReliefs, pcbCategoryFor } from "@hrms/domain";

type TaxProfileRow = {
  marital_status?: string | null;
  spouse_working?: boolean | null;
  spouse_disabled?: boolean | null;
  zakat_annual?: number | string | null;
  zakat_monthly?: number | string | null;
  tp1_payload?: { otherReliefs?: number } | null;
} | null;

type ProfileRow = {
  marital_status?: string | null;
  is_disabled?: boolean | null;
} | null;

type DependentRow = {
  dependent_type?: string | null;
  is_disabled?: boolean | null;
  in_higher_education?: boolean | null;
};

export function buildTp1InputFromEmployeeData(input: {
  taxProfile?: TaxProfileRow;
  profile?: ProfileRow;
  dependents?: DependentRow[] | null;
}) {
  const taxProfile = input.taxProfile;
  const profile = input.profile;
  const dependents = input.dependents ?? [];
  const children = dependents.filter((row) => row.dependent_type === "child");
  const childCount = children.length;
  const maritalStatus = taxProfile?.marital_status ?? profile?.marital_status ?? null;
  const tp1Payload = (taxProfile?.tp1_payload ?? {}) as { otherReliefs?: number };
  const spouseWorking = taxProfile?.spouse_working ?? null;
  const annualReliefs = computeTp1AnnualReliefs({
    maritalStatus,
    spouseWorking,
    childCount,
    children: children.map((child) => ({
      isDisabled: child.is_disabled ?? false,
      inHigherEducation: child.in_higher_education ?? false,
    })),
    isDisabled: profile?.is_disabled ?? false,
    spouseDisabled: taxProfile?.spouse_disabled ?? false,
  });

  return {
    maritalStatus,
    spouseWorking,
    childCount,
    maritalCategory: maritalStatus === "married" ? ("married" as const) : ("single" as const),
    pcbCategory: pcbCategoryFor({ maritalStatus, spouseWorking, childCount }),
    tp1: {
      zakatAnnual: String(taxProfile?.zakat_annual ?? 0),
      zakatMonthly: String(taxProfile?.zakat_monthly ?? 0),
      spouse: annualReliefs.spouse,
      children: annualReliefs.children,
      otherReliefs: Number(tp1Payload.otherReliefs ?? 0) + annualReliefs.self.toNumber(),
    },
  };
}
