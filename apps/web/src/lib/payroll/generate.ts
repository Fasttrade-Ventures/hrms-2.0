import { computeEmployeePayrun, money, paygScaleOrStandard, type PayFrequency, type WeekendMode } from "@hrms/domain";
import {
  ensureAwardEarningComponents,
  loadAwardLinesByEmployee,
  markStoredRateLines,
  payrunLinesFromAward,
  replaceBasicWithAward,
} from "@/lib/payroll/au/award-pay";
import {
  adjustmentLines,
  adjustmentResult,
  isAdjustmentNeeded,
  loadAuPaidForPeriod,
} from "@/lib/payroll/au/adjustment";
import {
  isWorkingHolidayMakerScale,
  loadAustralianStatutory,
  loadPriorPaymentsThisIncomeYear,
  loadYearToDateOrdinaryTimeEarnings,
} from "@/lib/payroll/au/statutory";
import type { CreatePayrunInput } from "@hrms/validation";

import { requireRoleOrPermission } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import {
  buildEmployeePayrunComputeInput,
  payrunItemPatchFromResult,
} from "@/lib/payroll/build-compute-input";
import { buildEmployeePayLines } from "@/lib/payroll/feeds";
import { buildPayrunItemComponentRows } from "@/lib/payroll/item-components";
import { assertStatutoryRulesAvailable, loadStatutoryRulePacks } from "@/lib/payroll/rules";
import { loadOrganizationCountry } from "@/lib/payroll/organization-country";
import { ensurePayrollComponents } from "@/lib/payroll/seed";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizationIdForWrite } from "@/lib/auth/organization-context";

function mapPayFrequency(cycle: string | null | undefined): PayFrequency {
  if (cycle === "weekly") return "weekly";
  if (cycle === "biweekly") return "biweekly";
  return "monthly";
}

export async function generateDraftPayrun(input: CreatePayrunInput): Promise<string> {
  await requireModule("payroll");
  await requireRoleOrPermission(["hr_administrator"], ["payroll_processor"]);
  await assertStatutoryRulesAvailable(input.earningPeriodEnd);
  const statutoryRules = await loadStatutoryRulePacks(input.earningPeriodEnd);

  const organizationId = await requireOrganizationIdForWrite();
  const supabase = await createClient();
  const country = await loadOrganizationCountry(supabase, organizationId);
  const australianStatutory =
    country === "AU" ? await loadAustralianStatutory(supabase, input.payDate) : null;

  if (input.scope === "pay_group" && !input.payGroupId) {
    throw new Error("Pay group is required when scope is pay group.");
  }

  let payGroupCycle: string | null = null;
  if (input.payGroupId) {
    const { data: payGroup } = await supabase
      .from("pay_groups")
      .select("cycle")
      .eq("id", input.payGroupId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    payGroupCycle = payGroup?.cycle ?? null;
  }

  const frequency = mapPayFrequency(payGroupCycle);
  const periodMonth = input.periodMonth ?? new Date(input.earningPeriodEnd).getMonth() + 1;

  if (input.payrunType === "adjustment" && country !== "AU") {
    let existing = supabase
      .from("payroll_payruns")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("period_year", input.periodYear)
      .eq("period_month", periodMonth);
    const payGroupId = input.scope === "pay_group" ? input.payGroupId : null;
    existing = payGroupId
      ? existing.eq("pay_group_id", payGroupId)
      : existing.is("pay_group_id", null);
    existing =
      input.periodWeek != null
        ? existing.eq("period_week", input.periodWeek)
        : existing.is("period_week", null);
    const { count, error: existingError } = await existing;
    if (existingError) throw new Error(existingError.message);
    if (count) throw new Error("A payrun already exists for this period.");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: payrun, error } = await supabase
    .from("payroll_payruns")
    .insert({
      organization_id: organizationId,
      pay_group_id: input.scope === "pay_group" ? input.payGroupId : null,
      period_year: input.periodYear,
      period_month: periodMonth,
      period_week: input.periodWeek ?? null,
      earning_period_start: input.earningPeriodStart,
      earning_period_end: input.earningPeriodEnd,
      pay_date: input.payDate,
      status: "draft",
      scope: input.scope,
      payrun_type: input.payrunType,
      last_edited_by: user?.id ?? null,
    })
    .select("id")
    .single();

  if (error || !payrun) throw new Error(error?.message ?? "Failed to create payrun.");

  const { logAuditEvent } = await import("@/lib/audit/log-event");
  await logAuditEvent({
    organizationId,
    actorUserId: user?.id ?? null,
    action: "payroll.payrun_created",
    resourceType: "payroll_payrun",
    resourceId: payrun.id,
    metadata: {
      periodYear: input.periodYear,
      periodMonth,
      scope: input.scope,
    },
  });

  const componentIdByCode = await ensurePayrollComponents(supabase, organizationId);

  let employeeQuery = supabase
    .from("employees")
    .select(
      `id, full_name, branch_id, join_date, last_working_date, status, pay_group_id,
       employee_profiles(basic_salary, hourly_rate, epf_employee_rate, epf_employer_rate, eis_eligible, date_of_birth, marital_status, is_foreign_worker, citizenship, tax_resident, is_disabled, lindung_opted_out, socso_first_contribution_after_55, first_schedule_manual_worker, is_domestic_worker, employment_basis, award_pack_id, award_classification_code, award_allowance_codes, tax_free_threshold, study_loan, payg_scale),
       employee_compensation(pay_basis, basic_salary, hourly_rate, daily_rate, ot_hourly_rate, voluntary_epf_extra_rate, socso_category_override),
       employee_tax_profiles(marital_status, spouse_working, spouse_disabled, zakat_annual, zakat_monthly, tp1_payload, tp3_payload, pcb_special_scheme, bik_amount, living_accommodation, pcb_manual_amount, pcb_manual_reason),
       employee_dependents(dependent_type, is_disabled, in_higher_education)`,
    )
    .eq("organization_id", organizationId)
    .or(
      country === "MY"
        ? `status.eq.active,last_working_date.gte.${input.earningPeriodStart}`
        : "status.eq.active",
    );

  if (input.scope === "pay_group" && input.payGroupId) {
    employeeQuery = employeeQuery.eq("pay_group_id", input.payGroupId);
  }

  const { data: employees, error: employeesError } = await employeeQuery;
  if (employeesError) throw new Error(employeesError.message);

  const { data: branches } = await supabase
    .from("branches")
    .select(
      "id, hrdf_enabled, hrdf_rate, lindung_enabled, lindung_employer_rate, epf_wage_rounding, weekend_mode",
    )
    .eq("organization_id", organizationId);
  const branchMap = new Map((branches ?? []).map((branch) => [branch.id, branch]));

  const payInputs =
    employees?.map((employee) => {
      const profile = Array.isArray(employee.employee_profiles)
        ? employee.employee_profiles[0]
        : employee.employee_profiles;
      const compensation = Array.isArray(employee.employee_compensation)
        ? employee.employee_compensation[0]
        : employee.employee_compensation;
      return {
        employeeId: employee.id,
        joinDate: employee.join_date,
        lastWorkingDate: country === "MY" ? (employee.last_working_date ?? null) : null,
        monthlyBasic: Number(compensation?.basic_salary ?? profile?.basic_salary ?? 0),
        payBasis: compensation?.pay_basis ?? "monthly",
        hourlyRate:
          compensation?.hourly_rate != null
            ? Number(compensation.hourly_rate)
            : country === "AU" && profile?.hourly_rate != null
              ? Number(profile.hourly_rate)
              : null,
        dailyRate: compensation?.daily_rate != null ? Number(compensation.daily_rate) : null,
        otHourlyRate:
          compensation?.ot_hourly_rate != null ? Number(compensation.ot_hourly_rate) : null,
        weekendMode: weekendModeOf(employee.branch_id ? branchMap.get(employee.branch_id) : null),
        firstScheduleManualWorker: Boolean(profile?.first_schedule_manual_worker),
      };
    }) ?? [];

  const overtimeHours = new Map<string, number>();
  const linesByEmployee = await buildEmployeePayLines(
    organizationId,
    input.earningPeriodStart,
    input.earningPeriodEnd,
    payInputs,
    country,
    overtimeHours,
  );
  if (country === "MY") {
    const { appendMalaysiaTerminationLines } = await import("@/lib/payroll/feeds/termination");
    await appendMalaysiaTerminationLines({
      organizationId,
      periodStart: input.earningPeriodStart,
      periodEnd: input.earningPeriodEnd,
      employees: payInputs,
      linesByEmployee,
    });
  }

  const awardLinesByEmployee =
    country === "AU"
      ? await loadAwardLinesByEmployee(
          supabase,
          organizationId,
          input.earningPeriodStart,
          input.earningPeriodEnd,
          (employees ?? []).map((employee) => {
            const profile = Array.isArray(employee.employee_profiles)
              ? employee.employee_profiles[0]
              : employee.employee_profiles;
            const classification = String(profile?.award_classification_code ?? "").trim();
            return {
              employeeId: employee.id,
              employeeName: employee.full_name,
              awardPackId: profile?.award_pack_id ?? null,
              classificationCode: classification || null,
              employmentBasis: profile?.employment_basis ?? null,
              allowanceCodes: Array.isArray(profile?.award_allowance_codes)
                ? profile.award_allowance_codes.map(String)
                : [],
            };
          }),
        )
      : new Map();
  if (awardLinesByEmployee.size > 0) {
    await ensureAwardEarningComponents(supabase, organizationId, componentIdByCode);
  }

  const { data: ytdRows } = await supabase
    .from("payroll_ytd_balances")
    .select(
      "employee_id, ytd_gross, ytd_epf_employee, ytd_socso_employee, ytd_eis_employee, ytd_pcb, ytd_zakat",
    )
    .eq("organization_id", organizationId)
    .eq("calendar_year", input.periodYear);

  const ytdMap = new Map((ytdRows ?? []).map((row) => [row.employee_id, row]));

  const australianAdjustment = country === "AU" && input.payrunType === "adjustment";
  const paidForPeriod = australianAdjustment
    ? await loadAuPaidForPeriod(
        supabase,
        organizationId,
        input.earningPeriodStart,
        input.earningPeriodEnd,
        payrun.id,
      )
    : new Map();
  const priorPayments =
    country === "AU"
      ? await loadPriorPaymentsThisIncomeYear(
          supabase,
          organizationId,
          (employees ?? [])
            .filter((employee) => {
              const profile = Array.isArray(employee.employee_profiles)
                ? employee.employee_profiles[0]
                : employee.employee_profiles;
              return isWorkingHolidayMakerScale(profile?.payg_scale);
            })
            .map((employee) => employee.id),
          input.earningPeriodStart,
          input.payDate,
        )
      : new Map<string, number>();
  const yearToDateOte =
    country === "AU"
      ? await loadYearToDateOrdinaryTimeEarnings(
          supabase,
          organizationId,
          (employees ?? []).map((employee) => employee.id),
          input.earningPeriodStart,
          input.payDate,
        )
      : new Map<string, number>();

  for (const employee of employees ?? []) {
    const profile = Array.isArray(employee.employee_profiles)
      ? employee.employee_profiles[0]
      : employee.employee_profiles;
    const compensation = Array.isArray(employee.employee_compensation)
      ? employee.employee_compensation[0]
      : employee.employee_compensation;
    const taxProfile = Array.isArray(employee.employee_tax_profiles)
      ? employee.employee_tax_profiles[0]
      : employee.employee_tax_profiles;
    const dependents = employee.employee_dependents ?? [];
    const branch = employee.branch_id ? branchMap.get(employee.branch_id) : null;
    const ytd = ytdMap.get(employee.id);

    let lines = linesByEmployee.get(employee.id) ?? [
      {
        code: "BASIC",
        amount: money(String(compensation?.basic_salary ?? profile?.basic_salary ?? 0)),
        flags: { isEpf: true, isSocso: true, isEis: true, isPcb: true, isHrdf: true },
      },
    ];
    if (country === "AU") {
      const awardLines = awardLinesByEmployee.get(employee.id);
      lines = awardLines
        ? replaceBasicWithAward(lines, payrunLinesFromAward(awardLines))
        : markStoredRateLines(lines);
    }

    const computeInput = buildEmployeePayrunComputeInput({
      lines,
      profile,
      compensation,
      taxProfile,
      dependents,
      branch,
      frequency,
      asOf: input.earningPeriodEnd,
      ytd,
      country,
      employmentAct:
        country === "MY"
          ? {
              overtimeHours: overtimeHours.get(employee.id) ?? 0,
              periodEnd: input.earningPeriodEnd,
              payDate: input.payDate,
              workDaysPerWeek: workDaysPerWeek(branch),
            }
          : undefined,
    });
    const fullResult = computeEmployeePayrun({
      ...computeInput,
      statutoryRules,
      ...(australianStatutory
        ? {
            au: {
              payDate: input.payDate,
              taxFreeThreshold: Boolean(profile?.tax_free_threshold),
              studyLoan: Boolean(profile?.study_loan),
              paygScale: paygScaleOrStandard(profile?.payg_scale),
              paygSchedule: australianStatutory.paygSchedule,
              superRate: australianStatutory.superRate,
              priorPaymentsThisIncomeYear: priorPayments.get(employee.id),
              yearToDateOrdinaryTimeEarnings: yearToDateOte.get(employee.id),
              hourlyRate:
                compensation?.hourly_rate != null
                  ? Number(compensation.hourly_rate)
                  : profile?.hourly_rate != null
                    ? Number(profile.hourly_rate)
                    : null,
              awardHourlyRate:
                awardLinesByEmployee
                  .get(employee.id)
                  ?.find((line: { code: string; rate?: number | null }) => line.code === "ordinary")
                  ?.rate ?? null,
              weeklyPay:
                compensation?.basic_salary != null
                  ? (Number(compensation.basic_salary) * 12) / 52
                  : profile?.basic_salary != null
                    ? (Number(profile.basic_salary) * 12) / 52
                    : null,
            },
          }
        : {}),
    });
    const paid = paidForPeriod.get(employee.id);
    const result = australianAdjustment ? adjustmentResult(fullResult, paid) : fullResult;
    const itemLines = australianAdjustment ? adjustmentLines(lines, paid) : lines;
    if (australianAdjustment && !isAdjustmentNeeded(result, itemLines)) continue;

    const { data: payrunItem, error: itemError } = await supabase
      .from("payroll_payrun_items")
      .insert({
        payrun_id: payrun.id,
        organization_id: organizationId,
        employee_id: employee.id,
        branch_id: employee.branch_id,
        ...payrunItemPatchFromResult(result),
        pcb_override_reason:
          taxProfile &&
          (taxProfile as { pcb_manual_amount?: unknown; pcb_manual_reason?: string | null }).pcb_manual_amount !=
            null
            ? ((taxProfile as { pcb_manual_reason?: string | null }).pcb_manual_reason ?? null)
            : null,
      })
      .select("id")
      .single();

    if (itemError || !payrunItem)
      throw new Error(itemError?.message ?? "Failed to create payrun item.");

    const componentRows = buildPayrunItemComponentRows(
      payrunItem.id,
      organizationId,
      componentIdByCode,
      itemLines,
      result,
    );

    if (componentRows.length > 0) {
      const { error: componentsError } = await supabase
        .from("payroll_item_components")
        .insert(componentRows);
      if (componentsError) throw new Error(componentsError.message);
    }
  }

  return payrun.id;
}

function weekendModeOf(branch: { weekend_mode?: string | null } | null | undefined): WeekendMode {
  const mode = branch?.weekend_mode;
  return mode === "fri_sat" || mode === "sun_only" ? mode : "sat_sun";
}

function workDaysPerWeek(branch: { weekend_mode?: string | null } | null | undefined): number {
  return weekendModeOf(branch) === "sun_only" ? 6 : 5;
}
