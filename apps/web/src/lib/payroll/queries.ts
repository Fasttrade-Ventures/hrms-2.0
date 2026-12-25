import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { orgTimezoneForCountry } from "@/lib/datetime/org-timezone";
import { currencyOrDefault, type DisplayCurrency } from "@/lib/money";

export type PayrunListItem = {
  id: string;
  periodYear: number;
  periodMonth: number;
  status: string;
  earningPeriodStart: string;
  earningPeriodEnd: string;
  payDate: string | null;
  scope: string;
  payrunType: string;
  payGroupName: string | null;
};

export type PayrunLineItem = {
  id: string;
  employeeNumber: string;
  employeeName: string;
  branchName: string | null;
  grossPay: string;
  basicPay: string | null;
  overtimePay?: string | null;
  epfEmployee: string;
  epfEmployer: string;
  socsoEmployee: string;
  socsoEmployer: string;
  eisEmployee: string;
  eisEmployer: string;
  pcb: string;
  pcbAutoAmount: number | null;
  pcbManualAmount: number | null;
  pcbOverrideReason: string | null;
  hrdfEmployer: string;
  netPay: string;
  requiresResolution: boolean;
  anomalyFlags: string[];
};

export type PayrunDetail = {
  id: string;
  periodYear: number;
  periodMonth: number;
  status: string;
  earningPeriodStart: string;
  earningPeriodEnd: string;
  payDate: string | null;
  scope: string;
  payrunType: string;
  payGroupName: string | null;
  /** Organization country and currency, for display. */
  country: "MY" | "AU";
  currency: DisplayCurrency;
  /** Organization time zone for timestamps such as the lock time. */
  timeZone: string;
  lockedAt: string | null;
  flaggedCount: number;
  itemTotal: number;
  page: number;
  pageSize: number;
  totals: {
    gross: number;
    overtime?: number;
    epfEmployee: number;
    epfEmployer: number;
    socsoEmployee: number;
    socsoEmployer: number;
    eisEmployee: number;
    eisEmployer: number;
    pcb: number;
    hrdfEmployer: number;
    paygWithholding: number;
    superGuarantee: number;
    net: number;
  };
  items: PayrunLineItem[];
};

export type PayGroupOption = {
  id: string;
  name: string;
  cycle: string;
  cutoffDay: number;
};

export async function listPayrunBranches(
  payrunId: string,
): Promise<Array<{ id: string; name: string }>> {
  await requireRole("hr_administrator", "director");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();

  const { data: items, error } = await supabase
    .from("payroll_payrun_items")
    .select("branch_id, branches(id, name)")
    .eq("payrun_id", payrunId)
    .eq("organization_id", organizationId);

  if (error) throw new Error(error.message);

  const map = new Map<string, string>();
  for (const row of items ?? []) {
    const branch = Array.isArray(row.branches) ? row.branches[0] : row.branches;
    if (branch?.id && branch?.name) map.set(branch.id, branch.name);
  }
  return [...map.entries()].map(([id, name]) => ({ id, name }));
}

export async function listPayruns(): Promise<PayrunListItem[]> {
  await requireRole("hr_administrator", "director");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("payroll_payruns")
    .select(
      "id, period_year, period_month, status, earning_period_start, earning_period_end, pay_date, scope, payrun_type, pay_groups(name)",
    )
    .eq("organization_id", await requireOrganizationId())
    .order("period_year", { ascending: false })
    .order("period_month", { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const payGroup = Array.isArray(row.pay_groups) ? row.pay_groups[0] : row.pay_groups;
    return {
      id: row.id,
      periodYear: row.period_year,
      periodMonth: row.period_month,
      status: row.status,
      earningPeriodStart: row.earning_period_start,
      earningPeriodEnd: row.earning_period_end,
      payDate: row.pay_date,
      scope: row.scope,
      payrunType: row.payrun_type,
      payGroupName: (payGroup as { name?: string } | null)?.name ?? null,
    };
  });
}

export async function listPayGroups(): Promise<PayGroupOption[]> {
  await requireRole("hr_administrator");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("pay_groups")
    .select("id, name, cycle, cutoff_day")
    .eq("organization_id", await requireOrganizationId())
    .order("name");

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    cycle: row.cycle,
    cutoffDay: row.cutoff_day,
  }));
}

export async function getPayrunDetail(
  payrunId: string,
  opts?: { page?: number; pageSize?: number },
): Promise<PayrunDetail | null> {
  await requireRole("hr_administrator", "director");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(opts?.pageSize ?? 50, 10), 200);
  const page = Math.max(opts?.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data: payrun, error } = await supabase
    .from("payroll_payruns")
    .select(
      "id, period_year, period_month, status, earning_period_start, earning_period_end, pay_date, scope, payrun_type, locked_at, pay_groups(name)",
    )
    .eq("id", payrunId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!payrun) return null;

  const { data: organization } = await supabase
    .from("organizations")
    .select("country, currency, timezone")
    .eq("id", organizationId)
    .maybeSingle();

  const [
    { data: items, error: itemsError, count: itemCount },
    { data: totalsRow, error: totalsError },
  ] = await Promise.all([
    supabase
      .from("payroll_payrun_items")
      .select(
        "id, gross_pay, epf_employee, epf_employer, socso_employee, socso_employer, eis_employee, eis_employer, pcb, pcb_auto_amount, pcb_override_reason, hrdf_employer, net_pay, requires_resolution, anomaly_flags, employees(employee_number, full_name, email, employee_tax_profiles(pcb_manual_amount, pcb_manual_reason)), branches(name)",
        { count: "exact" },
      )
      .eq("payrun_id", payrunId)
      .eq("organization_id", organizationId)
      .order("created_at")
      .range(from, to),
    supabase.rpc("payrun_item_totals", {
      p_organization_id: organizationId,
      p_payrun_id: payrunId,
    }),
  ]);

  if (itemsError) throw new Error(itemsError.message);
  if (totalsError) throw new Error(totalsError.message);

  const totalsSource = Array.isArray(totalsRow) ? totalsRow[0] : totalsRow;
  const flaggedCount = Number(totalsSource?.flagged_count ?? 0);

  const itemIds = (items ?? []).map((row) => row.id);
  const basicByItem = new Map<string, string>();
  const overtimeByItem = new Map<string, string>();

  if (itemIds.length > 0) {
    const { data: itemComponents } = await supabase
      .from("payroll_item_components")
      .select("payrun_item_id, amount, payroll_components(code)")
      .in("payrun_item_id", itemIds)
      .eq("organization_id", organizationId);

    for (const row of itemComponents ?? []) {
      const component = Array.isArray(row.payroll_components)
        ? row.payroll_components[0]
        : row.payroll_components;
      const code = (component as { code?: string } | null)?.code;
      if (code === "BASIC") {
        basicByItem.set(row.payrun_item_id, row.amount);
      } else if (code === "OT") {
        const current = Number(overtimeByItem.get(row.payrun_item_id) ?? 0);
        overtimeByItem.set(row.payrun_item_id, (current + Number(row.amount)).toFixed(2));
      }
    }
  }

  const mappedItems: PayrunLineItem[] = (items ?? []).map((row) => {
    const employee = Array.isArray(row.employees) ? row.employees[0] : row.employees;
    const taxProfileRelation = (
      employee as {
        employee_tax_profiles?:
          | { pcb_manual_amount?: string | number | null; pcb_manual_reason?: string | null }
          | Array<{ pcb_manual_amount?: string | number | null; pcb_manual_reason?: string | null }>
          | null;
      } | null
    )?.employee_tax_profiles;
    const taxProfile = Array.isArray(taxProfileRelation)
      ? taxProfileRelation[0]
      : taxProfileRelation;
    const branch = Array.isArray(row.branches) ? row.branches[0] : row.branches;
    return {
      id: row.id,
      employeeNumber: (employee as { employee_number?: string } | null)?.employee_number ?? "—",
      employeeName:
        (employee as { full_name?: string; email?: string } | null)?.full_name ??
        (employee as { email?: string } | null)?.email ??
        "Employee",
      branchName: (branch as { name?: string } | null)?.name ?? null,
      grossPay: row.gross_pay,
      basicPay: basicByItem.get(row.id) ?? null,
      overtimePay: overtimeByItem.get(row.id) ?? null,
      epfEmployee: row.epf_employee,
      epfEmployer: row.epf_employer,
      socsoEmployee: row.socso_employee,
      socsoEmployer: row.socso_employer,
      eisEmployee: row.eis_employee,
      eisEmployer: row.eis_employer,
      pcb: row.pcb,
      pcbAutoAmount:
        row.pcb_auto_amount === null || row.pcb_auto_amount === undefined
          ? null
          : Number(row.pcb_auto_amount),
      pcbManualAmount:
        taxProfile?.pcb_manual_amount === null || taxProfile?.pcb_manual_amount === undefined
          ? null
          : Number(taxProfile.pcb_manual_amount),
      pcbOverrideReason:
        (row as { pcb_override_reason?: string | null }).pcb_override_reason ??
        taxProfile?.pcb_manual_reason ??
        null,
      hrdfEmployer: row.hrdf_employer,
      netPay: row.net_pay,
      requiresResolution: row.requires_resolution,
      anomalyFlags: Array.isArray(row.anomaly_flags) ? (row.anomaly_flags as string[]) : [],
    };
  });

  const totalOvertime = (items ?? []).reduce(
    (sum, row) => sum + Number(overtimeByItem.get(row.id) ?? 0),
    0,
  );

  const totals = {
    gross: Number(totalsSource?.gross_pay ?? 0),
    overtime: totalOvertime,
    epfEmployee: Number(totalsSource?.epf_employee ?? 0),
    epfEmployer: Number(totalsSource?.epf_employer ?? 0),
    socsoEmployee: Number(totalsSource?.socso_employee ?? 0),
    socsoEmployer: Number(totalsSource?.socso_employer ?? 0),
    eisEmployee: Number(totalsSource?.eis_employee ?? 0),
    eisEmployer: Number(totalsSource?.eis_employer ?? 0),
    pcb: Number(totalsSource?.pcb ?? 0),
    hrdfEmployer: Number(totalsSource?.hrdf_employer ?? 0),
    paygWithholding: Number(totalsSource?.payg_withholding ?? 0),
    superGuarantee: Number(totalsSource?.super_guarantee ?? 0),
    net: Number(totalsSource?.net_pay ?? 0),
  };

  const payGroup = Array.isArray(payrun.pay_groups) ? payrun.pay_groups[0] : payrun.pay_groups;

  return {
    id: payrun.id,
    periodYear: payrun.period_year,
    periodMonth: payrun.period_month,
    status: payrun.status,
    earningPeriodStart: payrun.earning_period_start,
    earningPeriodEnd: payrun.earning_period_end,
    payDate: payrun.pay_date,
    scope: payrun.scope,
    payrunType: payrun.payrun_type,
    payGroupName: (payGroup as { name?: string } | null)?.name ?? null,
    country: organization?.country === "AU" ? "AU" : "MY",
    currency: currencyOrDefault(organization?.currency),
    timeZone:
      String(organization?.timezone ?? "").trim() ||
      orgTimezoneForCountry(organization?.country === "AU" ? "AU" : "MY", null),
    lockedAt: payrun.locked_at,
    flaggedCount: flaggedCount ?? 0,
    itemTotal: itemCount ?? mappedItems.length,
    page,
    pageSize,
    totals,
    items: mappedItems,
  };
}
