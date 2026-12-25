import { splitPayslipComponents } from "@/lib/payroll/payslip-lines";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { formatPortalMonth } from "@/lib/locale";
import { currencyOrDefault, type DisplayCurrency } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export type PayslipRow = {
  id: string;
  periodLabel: string;
  periodYear: number;
  periodMonth: number;
  grossPay: number;
  netPay: number;
  status: string;
  lockedAt: string | null;
};

export type PayslipDetail = PayslipRow & {
  country: "MY" | "AU";
  currency: DisplayCurrency;
  companyName: string | null;
  companyAddress: string | null;
  wagePeriodStart: string | null;
  wagePeriodEnd: string | null;
  payDate: string | null;
  employerName: string | null;
  abn: string | null;
  superFundName: string | null;
  employerEpfNumber: string | null;
  employerSocsoCode: string | null;
  employerLhdnNumber: string | null;
  employerHrdfNumber: string | null;
  epfEmployee: number;
  epfEmployer: number;
  socsoEmployee: number;
  socsoEmployer: number;
  eisEmployee: number;
  eisEmployer: number;
  pcb: number;
  paygWithholding: number;
  superGuarantee: number;
  components: {
    earnings: Array<{ code: string; name: string; amount: number; hours?: number | null; rate?: number | null }>;
    deductions: Array<{ code: string; name: string; amount: number }>;
    employer: Array<{ code: string; name: string; amount: number }>;
  };
};

function periodLabel(year: number, month: number, country: "MY" | "AU"): string {
  return formatPortalMonth(new Date(year, month - 1, 1), country);
}

export async function getPayslipCurrency(): Promise<DisplayCurrency> {
  const { organizationId } = await requireEmployeeContext();
  const supabase = await createClient();
  const { data } = await supabase
    .from("organizations")
    .select("currency")
    .eq("id", organizationId)
    .maybeSingle();
  return currencyOrDefault(data?.currency);
}

export type PayslipSummary = PayslipRow & {
  deductions: { label: string; amount: number }[];
  totalDeductions: number;
};

export async function listPayslips(): Promise<PayslipSummary[]> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("payroll_payrun_items")
    .select(
      "id, gross_pay, net_pay, epf_employee, socso_employee, eis_employee, pcb, lindung_employee, payg_withholding, payroll_payruns!inner(period_year, period_month, status, locked_at)",
    )
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .eq("payroll_payruns.status", "locked")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  const { data: organization } = await supabase
    .from("organizations")
    .select("country")
    .eq("id", organizationId)
    .maybeSingle();
  const country = organization?.country === "AU" ? "AU" : "MY";

  return (data ?? [])
    .map((row) => {
      const payrun = row.payroll_payruns as {
        period_year?: number;
        period_month?: number;
        status?: string;
        locked_at?: string | null;
      } | null;

      if (!payrun || payrun.status !== "locked") {
        return null;
      }

      const deductions = country === "MY" ? [
        { label: "Employee EPF", amount: Number(row.epf_employee ?? 0) },
        { label: "SOCSO", amount: Number(row.socso_employee ?? 0) },
        { label: "EIS", amount: Number(row.eis_employee ?? 0) },
        { label: "PCB (income tax)", amount: Number(row.pcb ?? 0) },
      ] : [{ label: "PAYG", amount: Number(row.payg_withholding ?? 0) }];
      if (country === "MY" && Number(row.lindung_employee) > 0) {
        deductions.push({ label: "Lindung", amount: Number(row.lindung_employee) });
      }
      // Reconcile displayed cents against locked amounts, including adjustments such as zakat.
      const totalCents = Math.round(Number(row.gross_pay) * 100) - Math.round(Number(row.net_pay) * 100);
      const remaining = totalCents - deductions.reduce((sum, item) => sum + Math.round(item.amount * 100), 0);
      if (remaining) deductions.push({ label: "Other adjustments", amount: remaining / 100 });

      return {
        deductions,
        totalDeductions: totalCents / 100,
        id: row.id,
        periodYear: payrun.period_year ?? 0,
        periodMonth: payrun.period_month ?? 0,
        periodLabel: periodLabel(payrun.period_year ?? 0, payrun.period_month ?? 0, country),
        grossPay: Number(row.gross_pay),
        netPay: Number(row.net_pay),
        status: payrun.status,
        lockedAt: payrun.locked_at ?? null,
      };
    })
    .filter((row): row is PayslipSummary => row !== null)
    .sort((a, b) => b.periodYear - a.periodYear || b.periodMonth - a.periodMonth);
}

export async function getPayslip(itemId: string): Promise<PayslipDetail | null> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("payroll_payrun_items")
    .select(
      `
      id,
      gross_pay,
      net_pay,
      epf_employee,
      epf_employer,
      socso_employee,
      socso_employer,
      eis_employee,
      eis_employer,
      pcb,
      payg_withholding,
      super_guarantee,
      branch_id,
      payroll_payruns!inner(period_year, period_month, status, locked_at, pay_date, earning_period_start, earning_period_end)
    `,
    )
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .eq("id", itemId)
    .eq("payroll_payruns.status", "locked")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const payrun = data.payroll_payruns as {
    period_year?: number;
    period_month?: number;
    status?: string;
    locked_at?: string | null;
    pay_date?: string | null;
    earning_period_start?: string | null;
    earning_period_end?: string | null;
  } | null;

  if (!payrun || payrun.status !== "locked") {
    return null;
  }

  const { data: componentRows, error: componentsError } = await supabase
    .from("payroll_item_components")
    .select("amount, hours, rate, payroll_components(code, name, component_type)")
    .eq("payrun_item_id", itemId)
    .eq("organization_id", organizationId)
    .order("created_at");

  if (componentsError) throw new Error(componentsError.message);

  const components = (componentRows ?? []).flatMap((row) => {
    const component = Array.isArray(row.payroll_components)
      ? row.payroll_components[0]
      : row.payroll_components;
    if (!component) return [];
    return [
      {
        code: component.code,
        name: component.name,
        componentType: component.component_type as string,
        amount: Number(row.amount),
        hours: row.hours != null ? Number(row.hours) : null,
        rate: row.rate != null ? Number(row.rate) : null,
      },
    ];
  });

  const { data: organization } = await supabase
    .from("organizations")
    .select("name, country, currency, company_address, abn")
    .eq("id", organizationId)
    .maybeSingle();
  const country = organization?.country === "AU" ? "AU" : "MY";
  const { data: branch } = data.branch_id
    ? await supabase
        .from("branches")
        .select(
          "address, epf_employer_number, socso_employer_code, lhdn_employer_number, hrdf_registration_number",
        )
        .eq("id", data.branch_id)
        .maybeSingle()
    : { data: null };
  const { payslipEmployerDetails } = await import("@/lib/payroll/payslip-employer");
  const employer = payslipEmployerDetails(organization, branch);
  const { data: profile } = await supabase
    .from("employee_profiles")
    .select("super_fund_name")
    .eq("employee_id", employeeId)
    .maybeSingle();

  return {
    country,
    currency: currencyOrDefault(organization?.currency),
    companyName: employer.companyName,
    companyAddress: employer.companyAddress,
    wagePeriodStart: payrun.earning_period_start ?? null,
    wagePeriodEnd: payrun.earning_period_end ?? null,
    payDate: payrun.pay_date ?? null,
    employerName: organization?.name ?? null,
    abn: organization?.abn ?? null,
    superFundName: profile?.super_fund_name ?? null,
    employerEpfNumber: country === "MY" ? employer.employerEpfNumber : null,
    employerSocsoCode: country === "MY" ? employer.employerSocsoCode : null,
    employerLhdnNumber: country === "MY" ? employer.employerLhdnNumber : null,
    employerHrdfNumber: country === "MY" ? employer.employerHrdfNumber : null,
    id: data.id,
    periodYear: payrun.period_year ?? 0,
    periodMonth: payrun.period_month ?? 0,
    periodLabel: periodLabel(payrun.period_year ?? 0, payrun.period_month ?? 0, country),
    grossPay: Number(data.gross_pay),
    netPay: Number(data.net_pay),
    status: payrun.status,
    lockedAt: payrun.locked_at ?? null,
    epfEmployee: Number(data.epf_employee),
    epfEmployer: Number(data.epf_employer),
    socsoEmployee: Number(data.socso_employee),
    socsoEmployer: Number(data.socso_employer),
    eisEmployee: Number(data.eis_employee),
    eisEmployer: Number(data.eis_employer),
    pcb: Number(data.pcb),
    paygWithholding: Number(data.payg_withholding ?? 0),
    superGuarantee: Number(data.super_guarantee ?? 0),
    components: splitPayslipComponents(components),
  };
}
