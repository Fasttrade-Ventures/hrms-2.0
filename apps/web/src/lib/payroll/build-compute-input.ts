import {
  computeEmployeePayrun,
  money,
  type Citizenship,
  type EmployeePayrunInput,
  type EmployeePayrunResult,
  type OrganizationCountry,
  type PayFrequency,
} from "@hrms/domain";

import { buildTp1InputFromEmployeeData } from "@/lib/payroll/tp1-profile";

type BranchSettings = {
  hrdf_enabled?: boolean | null;
  hrdf_rate?: number | null;
} | null;

type ProfileRow = {
  basic_salary?: number | null;
  epf_employee_rate?: number | null;
  epf_employer_rate?: number | null;
  eis_eligible?: boolean | null;
  date_of_birth?: string | null;
  marital_status?: string | null;
  is_foreign_worker?: boolean | null;
  citizenship?: string | null;
  tax_resident?: boolean | null;
  is_disabled?: boolean | null;
  lindung_opted_out?: boolean | null;
  socso_first_contribution_after_55?: boolean | null;
  is_domestic_worker?: boolean | null;
} | null;

type CompensationRow = {
  voluntary_epf_extra_rate?: number | null;
  socso_category_override?: string | null;
  basic_salary?: number | string | null;
  pay_basis?: string | null;
  hourly_rate?: number | string | null;
  daily_rate?: number | string | null;
} | null;

/** Pay-run facts the Employment Act checks need beyond the employee rows. */
export type EmploymentActRunContext = {
  overtimeHours?: number;
  periodEnd?: string;
  payDate?: string;
  workDaysPerWeek?: number;
};

type TaxProfileRow = Record<string, unknown> | null;

type DependentRow = {
  dependent_type: string;
  is_working?: boolean | null;
  is_disabled?: boolean | null;
  in_higher_education?: boolean | null;
};

type YtdRow = {
  ytd_gross?: number | null;
  ytd_epf_employee?: number | null;
  ytd_socso_employee?: number | null;
  ytd_eis_employee?: number | null;
  ytd_pcb?: number | null;
  ytd_zakat?: number | null;
} | null;

/** Null when HR has not recorded it; the legacy foreign-worker flag still counts. */
function citizenshipFromProfile(profile: ProfileRow | undefined): Citizenship | null {
  const value = profile?.citizenship;
  if (value === "citizen" || value === "pr" || value === "foreign") return value;
  return profile?.is_foreign_worker ? "foreign" : null;
}

export function buildEmployeePayrunComputeInput(input: {
  lines: EmployeePayrunInput["lines"];
  profile?: ProfileRow;
  compensation?: CompensationRow;
  taxProfile?: TaxProfileRow;
  dependents: DependentRow[] | DependentRow | null | undefined;
  branch?: BranchSettings;
  frequency: PayFrequency;
  asOf: string;
  ytd?: YtdRow;
  /** `organizations.country`. Omitted means Malaysia. */
  country?: OrganizationCountry;
  /** Malaysia: enables the Employment Act checks. Omitted means no checks (calculator, tests). */
  employmentAct?: EmploymentActRunContext;
}): EmployeePayrunInput {
  const dependents = Array.isArray(input.dependents)
    ? input.dependents
    : input.dependents
      ? [input.dependents]
      : [];

  const tp1 = buildTp1InputFromEmployeeData({
    taxProfile: input.taxProfile,
    profile: input.profile,
    dependents,
    asOf: input.asOf,
  });

  return {
    country: input.country ?? "MY",
    lines: input.lines,
    dateOfBirth: input.profile?.date_of_birth ?? null,
    asOf: input.asOf,
    eisEligible: input.profile?.eis_eligible ?? true,
    epfEmployeeRate: Number(input.profile?.epf_employee_rate ?? 11),
    epfEmployerRate: Number(input.profile?.epf_employer_rate ?? 13),
    voluntaryEpfExtraRate: Number(input.compensation?.voluntary_epf_extra_rate ?? 0),
    socsoCategoryOverride: (input.compensation?.socso_category_override as "cat1" | "cat2" | null) ?? undefined,
    socsoFirstContributionAfter55: Boolean(input.profile?.socso_first_contribution_after_55),
    frequency: input.frequency,
    ytd: {
      gross: money(String(input.ytd?.ytd_gross ?? 0)),
      epf: money(String(input.ytd?.ytd_epf_employee ?? 0)),
      pcb: money(String(input.ytd?.ytd_pcb ?? 0)),
      socso: money(String(input.ytd?.ytd_socso_employee ?? 0)),
      eis: money(String(input.ytd?.ytd_eis_employee ?? 0)),
      zakat: money(String(input.ytd?.ytd_zakat ?? 0)),
    },
    tp1: {
      zakatAnnual: money(tp1.tp1.zakatAnnual),
      spouse: tp1.tp1.spouse,
      children: tp1.tp1.children,
      other: money(tp1.tp1.otherReliefs),
    },
    zakatMonthly: money(tp1.tp1.zakatMonthly),
    hrdfEnabled: Boolean(input.branch?.hrdf_enabled),
    hrdfRate: Number(input.branch?.hrdf_rate ?? 0.01),
    lindungOptedOut: Boolean(input.profile?.lindung_opted_out),
    isForeignWorker: Boolean(input.profile?.is_foreign_worker),
    citizenship: citizenshipFromProfile(input.profile),
    taxResident: input.profile?.tax_resident ?? true,
    domesticWorker: Boolean(input.profile?.is_domestic_worker),
    bikAnnual: money(String((input.taxProfile as { bik_amount?: number } | null)?.bik_amount ?? 0)),
    livingAccommodationAnnual: money(
      String((input.taxProfile as { living_accommodation?: number } | null)?.living_accommodation ?? 0),
    ),
    pcbSpecialScheme: (() => {
      const scheme = (input.taxProfile as { pcb_special_scheme?: string | null } | null)?.pcb_special_scheme;
      return scheme === "rep" || scheme === "knowledge_worker" || scheme === "c_suite" ? scheme : null;
    })(),
    maritalCategory: tp1.maritalCategory,
    pcbCategory: tp1.pcbCategory,
    pcbManualAmount:
      input.taxProfile &&
      input.taxProfile.pcb_manual_amount !== undefined &&
      input.taxProfile.pcb_manual_amount !== null &&
      String(input.taxProfile.pcb_manual_amount) !== ""
        ? money(String(input.taxProfile.pcb_manual_amount))
        : null,
    ...(input.employmentAct && (input.country ?? "MY") === "MY"
      ? {
          employmentAct: {
            ...input.employmentAct,
            monthlyBasic: Math.max(
              Number(input.compensation?.basic_salary ?? input.profile?.basic_salary ?? 0),
              input.lines
                .filter((line) => line.code === "BASIC")
                .reduce((total, line) => total + line.amount.toNumber(), 0),
            ),
            payBasis: input.compensation?.pay_basis ?? "monthly",
            hourlyRate: input.compensation?.hourly_rate != null ? Number(input.compensation.hourly_rate) : null,
            dailyRate: input.compensation?.daily_rate != null ? Number(input.compensation.daily_rate) : null,
          },
        }
      : {}),
  };
}

export function computeEmployeePayrunFromRows(
  input: Parameters<typeof buildEmployeePayrunComputeInput>[0],
): EmployeePayrunResult {
  return computeEmployeePayrun(buildEmployeePayrunComputeInput(input));
}

export function payrunItemPatchFromResult(result: EmployeePayrunResult) {
  return {
    gross_pay: result.gross.toFixed(2),
    statutory_wage_base: result.epfWageBase.toFixed(2),
    epf_wage_base: result.epfWageBase.toFixed(2),
    socso_wage_base: result.socsoWageBase.toFixed(2),
    pcb_wage_base: result.pcbWageBase.toFixed(2),
    epf_employee: result.epfEmployee.toFixed(2),
    epf_employer: result.epfEmployer.toFixed(2),
    socso_employee: result.socsoEmployee.toFixed(2),
    socso_employer: result.socsoEmployer.toFixed(2),
    eis_employee: result.eisEmployee.toFixed(2),
    eis_employer: result.eisEmployer.toFixed(2),
    pcb: result.pcb.toFixed(2),
    pcb_auto_amount: result.pcbAuto.toFixed(2),
    hrdf_employer: result.hrdfEmployer.toFixed(2),
    lindung_employee: result.lindungEmployee.toFixed(2),
    lindung_employer: result.lindungEmployer.toFixed(2),
    net_pay: result.net.toFixed(2),
    payg_withholding: result.paygWithholding.toFixed(2),
    super_guarantee: result.superGuarantee.toFixed(2),
    ordinary_time_earnings: result.ordinaryTimeEarnings.toFixed(2),
    requires_resolution: result.requiresResolution,
    anomaly_flags: result.anomalyFlags,
  };
}
