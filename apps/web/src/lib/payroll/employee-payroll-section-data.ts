import type { EmployeeDetail } from "@/lib/employees/queries";
import {
  getEmployeeCompensation,
  ensureEmployeeTaxProfile,
  getEmployeeTaxProfile,
  listAllowanceComponents,
  listRecurringAllowances,
  type AllowanceComponentOption,
  type EmployeeCompensation,
  type EmployeeTaxProfile,
  type RecurringAllowance,
} from "@/lib/payroll/compensation";
import { ensurePayrollComponents } from "@/lib/payroll/seed";
import { currencyOrDefault, type DisplayCurrency } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export type EmployeePayrollSectionData = {
  compensation: EmployeeCompensation;
  allowances: RecurringAllowance[];
  allowanceComponents: AllowanceComponentOption[];
  taxProfile: EmployeeTaxProfile;
  country: "MY" | "AU";
  currency: DisplayCurrency;
};

export async function getEmployeePayrollSectionData(
  employee: EmployeeDetail,
): Promise<EmployeePayrollSectionData> {
  const supabase = await createClient();
  const { requireOrganizationId } = await import("@/lib/auth/organization-context");
  const organizationId = await requireOrganizationId();
  await ensurePayrollComponents(supabase, organizationId).catch(() => null);

  await ensureEmployeeTaxProfile(employee.id).catch(() => null);

  const [compensation, allowances, allowanceComponents, taxProfile] = await Promise.all([
    getEmployeeCompensation(employee.id).catch(() => null),
    listRecurringAllowances(employee.id).catch(() => []),
    listAllowanceComponents().catch(() => []),
    getEmployeeTaxProfile(employee.id).catch(() => null),
  ]);

  const { data: organization } = await supabase
    .from("organizations")
    .select("country, currency")
    .eq("id", organizationId)
    .maybeSingle();

  const childCount = employee.dependents.filter((row) => row.dependentType === "child").length;

  return {
    country: organization?.country === "AU" ? "AU" : "MY",
    currency: currencyOrDefault(organization?.currency),
    compensation: compensation ?? {
      payBasis: employee.profile.payBasis ?? "monthly",
      basicSalary: employee.profile.basicSalary,
      hourlyRate: null,
      dailyRate: null,
      otHourlyRate: null,
      voluntaryEpfExtraRate: employee.profile.voluntaryEpfExtraRate,
      socsoCategoryOverride: null,
      epfEmployeeRate: employee.profile.epfEmployeeRate,
      epfEmployerRate: employee.profile.epfEmployerRate,
      eisEligible: employee.profile.eisEligible,
    },
    allowances,
    allowanceComponents,
    taxProfile: taxProfile ?? {
      maritalStatus: employee.profile.maritalStatus,
      spouseWorking:
        employee.dependents.find((row) => row.dependentType === "spouse")?.isWorking ?? null,
      spouseDisabled: false,
      childCount,
      zakatAnnual: 0,
      zakatMonthly: 0,
      otherReliefs: 0,
      tp1Claims: {},
      tp3Claims: {},
      pcbSpecialScheme: null,
      ytdGross: 0,
      ytdEpf: 0,
      ytdPcb: 0,
      ytdSocso: 0,
      ytdEis: 0,
      ytdZakat: 0,
      bikAmount: 0,
      livingAccommodation: 0,
      esosBenefit: 0,
      taxBorneByEmployer: 0,
      openingBalance: false,
      pcbManualAmount: null,
      pcbManualReason: null,
    },
  };
}
