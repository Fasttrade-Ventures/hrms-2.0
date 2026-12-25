import {
  computeEmployeePayrun,
  money,
  type EmployeePayrunResult,
  type PayrunLine,
} from "@hrms/domain";

import {
  adjustmentResult,
  fullLinesFromAdjustment,
  loadAuPaidForPeriod,
} from "@/lib/payroll/au/adjustment";
import { markRecomputedAuLines } from "@/lib/payroll/au/award-pay";
import {
  australianPayInput,
  isWorkingHolidayMakerScale,
  loadPriorPaymentsThisIncomeYear,
} from "@/lib/payroll/au/statutory";

import { requireRoleOrPermission } from "@/lib/auth/session";
import {
  buildEmployeePayrunComputeInput,
  payrunItemPatchFromResult,
  type EmploymentActRunContext,
} from "@/lib/payroll/build-compute-input";
import { fetchApprovedOtForPeriod } from "@/lib/payroll/feeds/overtime";
import { buildPayrunItemComponentRows } from "@/lib/payroll/item-components";
import { loadOrganizationCountry } from "@/lib/payroll/organization-country";
import { ensurePayrollComponents } from "@/lib/payroll/seed";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { setEmployeePcbManualAmount } from "@/lib/payroll/compensation";

const STATUTORY_CODES = new Set([
  "DED_EPF",
  "DED_SOCSO",
  "DED_EIS",
  "DED_PCB",
  "DED_LINDUNG",
  "DED_ZAKAT",
  "ER_EPF",
  "ER_SOCSO",
  "ER_EIS",
  "ER_HRDF",
  "ER_LINDUNG",
]);

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function employmentActContextFor(
  supabase: ServerClient,
  organizationId: string,
  employeeId: string,
  payrun: { earning_period_start: string; earning_period_end: string; pay_date: string },
  branch: { weekend_mode?: string | null } | null,
): Promise<EmploymentActRunContext> {
  const rows = await fetchApprovedOtForPeriod(
    supabase,
    organizationId,
    payrun.earning_period_start,
    payrun.earning_period_end,
    [employeeId],
  );
  return {
    overtimeHours: rows.reduce((total, row) => total + Number(row.hours), 0),
    periodEnd: payrun.earning_period_end,
    payDate: payrun.pay_date,
    workDaysPerWeek: branch?.weekend_mode === "sun_only" ? 6 : 5,
  };
}

/**
 * Recomputes a draft item from its stored lines. An Australian adjustment item stores only the
 * difference, so what was already paid is added back before PAYG and super are worked out.
 */
export async function recomputePayrunItem(input: {
  supabase: ServerClient;
  organizationId: string;
  country: "MY" | "AU";
  payrunId: string;
  employeeId: string;
  payrun: {
    payrun_type?: string | null;
    earning_period_start: string;
    earning_period_end: string;
    pay_date: string;
  };
  profile: Parameters<typeof australianPayInput>[3];
  lines: PayrunLine[];
  buildInput: (lines: PayrunLine[]) => ReturnType<typeof buildEmployeePayrunComputeInput>;
}): Promise<EmployeePayrunResult> {
  if (input.country !== "AU") {
    const { loadStatutoryRulePacks } = await import("@/lib/payroll/rules");
    return computeEmployeePayrun({
      ...input.buildInput(input.lines),
      statutoryRules: await loadStatutoryRulePacks(input.payrun.earning_period_end),
    });
  }
  const adjustment = input.payrun.payrun_type === "adjustment";
  const paid = adjustment
    ? (
        await loadAuPaidForPeriod(
          input.supabase,
          input.organizationId,
          input.payrun.earning_period_start,
          input.payrun.earning_period_end,
          input.payrunId,
        )
      ).get(input.employeeId)
    : undefined;
  const prior = isWorkingHolidayMakerScale(input.profile?.payg_scale)
    ? (
        await loadPriorPaymentsThisIncomeYear(
          input.supabase,
          input.organizationId,
          [input.employeeId],
          input.payrun.earning_period_start,
          input.payrun.pay_date,
        )
      ).get(input.employeeId)
    : undefined;
  const au = await australianPayInput(
    input.supabase,
    input.country,
    input.payrun.earning_period_end,
    input.profile,
    prior,
  );
  const lines = markRecomputedAuLines(
    adjustment ? fullLinesFromAdjustment(input.lines, paid) : input.lines,
  );
  const computeInput = input.buildInput(lines);
  const full = computeEmployeePayrun(au ? { ...computeInput, au } : computeInput);
  return adjustment ? adjustmentResult(full, paid) : full;
}

export async function editPayrunLine(
  payrunItemId: string,
  componentCode: string,
  amount: number,
): Promise<void> {
  const session = await requireRoleOrPermission(["hr_administrator"], ["payroll_processor"]);
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();

  const { data: item, error: itemError } = await supabase
    .from("payroll_payrun_items")
    .select(
      `id, payrun_id, employee_id, branch_id,
       payroll_payruns(status, period_year, payrun_type, earning_period_start, earning_period_end, pay_date, pay_groups(cycle)),
       employees(
         join_date,
         employee_profiles(basic_salary, epf_employee_rate, epf_employer_rate, eis_eligible, date_of_birth, marital_status, is_foreign_worker, citizenship, tax_resident, is_disabled, lindung_opted_out, socso_first_contribution_after_55, is_domestic_worker, tax_free_threshold, study_loan, payg_scale),
         employee_compensation(voluntary_epf_extra_rate, socso_category_override, basic_salary, pay_basis, hourly_rate, daily_rate),
         employee_tax_profiles(marital_status, spouse_working, spouse_disabled, zakat_annual, zakat_monthly, tp1_payload, tp3_payload, pcb_special_scheme, bik_amount, living_accommodation, pcb_manual_amount),
         employee_dependents(dependent_type, is_disabled, in_higher_education)
       )`,
    )
    .eq("id", payrunItemId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (itemError) throw new Error(itemError.message);
  if (!item) throw new Error("Payrun line not found.");

  const payrun = Array.isArray(item.payroll_payruns)
    ? item.payroll_payruns[0]
    : item.payroll_payruns;
  if (!payrun || payrun.status !== "draft") {
    throw new Error("Only draft payrun lines can be edited.");
  }

  const componentIdByCode = await ensurePayrollComponents(supabase, organizationId);
  const componentId = componentIdByCode.get(componentCode);
  if (!componentId) throw new Error("Unknown payroll component.");

  const { data: components, error: componentsError } = await supabase
    .from("payroll_item_components")
    .select("id, amount, payroll_components(code, is_epf, is_socso, is_eis, is_pcb, is_hrdf)")
    .eq("payrun_item_id", payrunItemId);

  if (componentsError) throw new Error(componentsError.message);

  const existing = (components ?? []).find((row) => {
    const code = (
      Array.isArray(row.payroll_components) ? row.payroll_components[0] : row.payroll_components
    ) as { code?: string } | null;
    return code?.code === componentCode;
  });

  if (existing) {
    await supabase
      .from("payroll_item_components")
      .update({ amount: amount.toFixed(2) })
      .eq("id", existing.id);
  } else {
    await supabase.from("payroll_item_components").insert({
      payrun_item_id: payrunItemId,
      organization_id: organizationId,
      component_id: componentId,
      amount: amount.toFixed(2),
    });
  }

  const { data: refreshedComponents } = await supabase
    .from("payroll_item_components")
    .select("amount, payroll_components(code, is_epf, is_socso, is_eis, is_pcb, is_hrdf)")
    .eq("payrun_item_id", payrunItemId);

  const lines: PayrunLine[] = [];
  for (const row of refreshedComponents ?? []) {
    const component = (
      Array.isArray(row.payroll_components) ? row.payroll_components[0] : row.payroll_components
    ) as {
      code?: string;
      is_epf?: boolean;
      is_socso?: boolean;
      is_eis?: boolean;
      is_pcb?: boolean;
      is_hrdf?: boolean;
    } | null;
    if (!component?.code || STATUTORY_CODES.has(component.code)) continue;
    lines.push({
      code: component.code,
      amount: money(row.amount),
      flags: {
        isEpf: Boolean(component.is_epf),
        isSocso: Boolean(component.is_socso),
        isEis: Boolean(component.is_eis),
        isPcb: Boolean(component.is_pcb),
        isHrdf: Boolean(component.is_hrdf),
      },
    });
  }

  const employee = Array.isArray(item.employees) ? item.employees[0] : item.employees;
  const profile = Array.isArray(employee?.employee_profiles)
    ? employee?.employee_profiles[0]
    : employee?.employee_profiles;
  const compensation = Array.isArray(employee?.employee_compensation)
    ? employee?.employee_compensation[0]
    : employee?.employee_compensation;
  const taxProfile = Array.isArray(employee?.employee_tax_profiles)
    ? employee?.employee_tax_profiles[0]
    : employee?.employee_tax_profiles;
  const dependents = employee?.employee_dependents ?? [];

  const { data: ytd } = await supabase
    .from("payroll_ytd_balances")
    .select("ytd_gross, ytd_epf_employee, ytd_socso_employee, ytd_eis_employee, ytd_pcb, ytd_zakat")
    .eq("employee_id", item.employee_id)
    .eq("calendar_year", payrun.period_year)
    .maybeSingle();

  const { data: branch } = item.branch_id
    ? await supabase
        .from("branches")
        .select(
          "hrdf_enabled, hrdf_rate, lindung_enabled, lindung_employer_rate, epf_wage_rounding, weekend_mode",
        )
        .eq("id", item.branch_id)
        .maybeSingle()
    : { data: null };

  const payGroup = Array.isArray(payrun.pay_groups) ? payrun.pay_groups[0] : payrun.pay_groups;
  const frequency =
    payGroup?.cycle === "weekly"
      ? "weekly"
      : payGroup?.cycle === "biweekly"
        ? "biweekly"
        : "monthly";

  const country = await loadOrganizationCountry(supabase, organizationId);
  const employmentAct =
    country === "MY"
      ? await employmentActContextFor(supabase, organizationId, item.employee_id, payrun, branch)
      : undefined;
  const result = await recomputePayrunItem({
    supabase,
    organizationId,
    country,
    payrunId: item.payrun_id,
    employeeId: item.employee_id,
    payrun,
    profile: profile ?? null,
    lines,
    buildInput: (computeLines) =>
      buildEmployeePayrunComputeInput({
        lines: computeLines,
        profile,
        compensation,
        taxProfile,
        dependents,
        branch,
        frequency,
        asOf: payrun.earning_period_end,
        ytd,
        country,
        employmentAct,
      }),
  });

  await supabase
    .from("payroll_payrun_items")
    .update(payrunItemPatchFromResult(result))
    .eq("id", payrunItemId);

  await supabase
    .from("payroll_item_components")
    .delete()
    .eq("payrun_item_id", payrunItemId)
    .in(
      "component_id",
      [...STATUTORY_CODES]
        .map((code) => componentIdByCode.get(code))
        .filter((id): id is string => Boolean(id)),
    );

  const statutoryRows = buildPayrunItemComponentRows(
    payrunItemId,
    organizationId,
    componentIdByCode,
    lines,
    result,
  ).filter((row) => {
    const code = [...componentIdByCode.entries()].find(([, id]) => id === row.component_id)?.[0];
    return code ? STATUTORY_CODES.has(code) : false;
  });

  if (statutoryRows.length > 0) {
    await supabase.from("payroll_item_components").insert(statutoryRows);
  }

  await supabase
    .from("payroll_payruns")
    .update({ last_edited_by: session.user.id })
    .eq("id", item.payrun_id);
}

export async function overridePayrunPcb(
  payrunItemId: string,
  amount: number | null,
  userId: string,
  reason?: string | null,
): Promise<void> {
  await requireRoleOrPermission(["hr_administrator"], ["payroll_processor"]);
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();

  const { data: item, error: itemError } = await supabase
    .from("payroll_payrun_items")
    .select(
      `id, payrun_id, employee_id, branch_id,
       payroll_payruns(status, period_year, payrun_type, earning_period_start, earning_period_end, pay_date, pay_groups(cycle)),
       employees(
         join_date,
         employee_profiles(basic_salary, epf_employee_rate, epf_employer_rate, eis_eligible, date_of_birth, marital_status, is_foreign_worker, citizenship, tax_resident, is_disabled, lindung_opted_out, socso_first_contribution_after_55, is_domestic_worker, tax_free_threshold, study_loan, payg_scale),
         employee_compensation(voluntary_epf_extra_rate, socso_category_override, basic_salary, pay_basis, hourly_rate, daily_rate),
         employee_dependents(dependent_type, is_disabled, in_higher_education)
       )`,
    )
    .eq("id", payrunItemId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (itemError) throw new Error(itemError.message);
  if (!item) throw new Error("Payrun line not found.");

  const payrun = Array.isArray(item.payroll_payruns)
    ? item.payroll_payruns[0]
    : item.payroll_payruns;
  if (!payrun || payrun.status !== "draft") {
    throw new Error("Only draft payrun lines can be edited.");
  }

  await setEmployeePcbManualAmount(item.employee_id, amount, userId, reason);

  const componentIdByCode = await ensurePayrollComponents(supabase, organizationId);
  const { data: components, error: componentsError } = await supabase
    .from("payroll_item_components")
    .select("amount, payroll_components(code, is_epf, is_socso, is_eis, is_pcb, is_hrdf)")
    .eq("payrun_item_id", payrunItemId);

  if (componentsError) throw new Error(componentsError.message);

  const lines: PayrunLine[] = [];
  for (const row of components ?? []) {
    const component = (
      Array.isArray(row.payroll_components) ? row.payroll_components[0] : row.payroll_components
    ) as {
      code?: string;
      is_epf?: boolean;
      is_socso?: boolean;
      is_eis?: boolean;
      is_pcb?: boolean;
      is_hrdf?: boolean;
    } | null;
    if (!component?.code || STATUTORY_CODES.has(component.code)) continue;
    lines.push({
      code: component.code,
      amount: money(row.amount),
      flags: {
        isEpf: Boolean(component.is_epf),
        isSocso: Boolean(component.is_socso),
        isEis: Boolean(component.is_eis),
        isPcb: Boolean(component.is_pcb),
        isHrdf: Boolean(component.is_hrdf),
      },
    });
  }

  const employee = Array.isArray(item.employees) ? item.employees[0] : item.employees;
  const profile = Array.isArray(employee?.employee_profiles)
    ? employee?.employee_profiles[0]
    : employee?.employee_profiles;
  const compensation = Array.isArray(employee?.employee_compensation)
    ? employee?.employee_compensation[0]
    : employee?.employee_compensation;
  const dependents = employee?.employee_dependents ?? [];

  const { data: taxProfile, error: taxProfileError } = await supabase
    .from("employee_tax_profiles")
    .select(
      "marital_status, spouse_working, spouse_disabled, zakat_annual, zakat_monthly, tp1_payload, tp3_payload, pcb_special_scheme, bik_amount, living_accommodation, pcb_manual_amount",
    )
    .eq("employee_id", item.employee_id)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (taxProfileError) throw new Error(taxProfileError.message);

  const { data: ytd } = await supabase
    .from("payroll_ytd_balances")
    .select("ytd_gross, ytd_epf_employee, ytd_socso_employee, ytd_eis_employee, ytd_pcb, ytd_zakat")
    .eq("employee_id", item.employee_id)
    .eq("calendar_year", payrun.period_year)
    .maybeSingle();

  const { data: branch } = item.branch_id
    ? await supabase
        .from("branches")
        .select(
          "hrdf_enabled, hrdf_rate, lindung_enabled, lindung_employer_rate, epf_wage_rounding, weekend_mode",
        )
        .eq("id", item.branch_id)
        .maybeSingle()
    : { data: null };

  const payGroup = Array.isArray(payrun.pay_groups) ? payrun.pay_groups[0] : payrun.pay_groups;
  const frequency =
    payGroup?.cycle === "weekly"
      ? "weekly"
      : payGroup?.cycle === "biweekly"
        ? "biweekly"
        : "monthly";

  const country = await loadOrganizationCountry(supabase, organizationId);
  const employmentAct =
    country === "MY"
      ? await employmentActContextFor(supabase, organizationId, item.employee_id, payrun, branch)
      : undefined;
  const result = await recomputePayrunItem({
    supabase,
    organizationId,
    country,
    payrunId: item.payrun_id,
    employeeId: item.employee_id,
    payrun,
    profile: profile ?? null,
    lines,
    buildInput: (computeLines) =>
      buildEmployeePayrunComputeInput({
        lines: computeLines,
        profile,
        compensation,
        taxProfile,
        dependents,
        branch,
        frequency,
        asOf: payrun.earning_period_end,
        ytd,
        country,
        employmentAct,
      }),
  });

  const { error: itemUpdateError } = await supabase
    .from("payroll_payrun_items")
    .update({
      ...payrunItemPatchFromResult(result),
      pcb_override_reason: amount === null ? null : (reason?.trim() || null),
    })
    .eq("id", payrunItemId);

  if (itemUpdateError) throw new Error(itemUpdateError.message);

  const { error: statutoryDeleteError } = await supabase
    .from("payroll_item_components")
    .delete()
    .eq("payrun_item_id", payrunItemId)
    .in(
      "component_id",
      [...STATUTORY_CODES]
        .map((code) => componentIdByCode.get(code))
        .filter((id): id is string => Boolean(id)),
    );

  if (statutoryDeleteError) throw new Error(statutoryDeleteError.message);

  const statutoryRows = buildPayrunItemComponentRows(
    payrunItemId,
    organizationId,
    componentIdByCode,
    lines,
    result,
  ).filter((row) => {
    const code = [...componentIdByCode.entries()].find(([, id]) => id === row.component_id)?.[0];
    return code ? STATUTORY_CODES.has(code) : false;
  });

  if (statutoryRows.length > 0) {
    const { error: statutoryInsertError } = await supabase
      .from("payroll_item_components")
      .insert(statutoryRows);
    if (statutoryInsertError) throw new Error(statutoryInsertError.message);
  }

  const { error: payrunUpdateError } = await supabase
    .from("payroll_payruns")
    .update({ last_edited_by: userId })
    .eq("id", item.payrun_id);

  if (payrunUpdateError) throw new Error(payrunUpdateError.message);
}
