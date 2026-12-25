import {
  loadPaygSchedule,
  paygScaleOrStandard,
  requirePaygSchedule,
  requireSuperRate,
  type AuPayInput,
  type PaygSchedule,
  type SuperRateRow,
} from "@hrms/domain";

import { bundledPaygSchedules } from "@/lib/payroll/au/bundled";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function dateOnly(value: unknown): string {
  return String(value ?? "").slice(0, 10);
}

/**
 * Uploaded schedules come first so they win over a bundled one with the same start date.
 * requirePaygSchedule keeps that order because the sort is stable.
 */
export function mergePaygSchedules(
  uploaded: PaygSchedule[],
  bundled: PaygSchedule[],
): PaygSchedule[] {
  return [...uploaded, ...bundled];
}

/** Loads the company PAYG schedule and the super guarantee rate for a pay date. */
export async function loadAustralianStatutory(
  supabase: ServerClient,
  payDate: string,
): Promise<{ paygSchedule: PaygSchedule; superRate: number }> {
  const { data, error } = await supabase
    .from("statutory_rule_versions")
    .select("rule_set, effective_from, effective_to, payload")
    .in("rule_set", ["au_payg", "au_super_guarantee"]);
  if (error) throw new Error(error.message);

  const schedules: PaygSchedule[] = [];
  const rates: SuperRateRow[] = [];
  for (const row of data ?? []) {
    if (row.rule_set === "au_payg") {
      schedules.push(loadPaygSchedule(row.payload));
      continue;
    }
    const payload = (row.payload ?? {}) as { rate?: unknown };
    rates.push({
      effectiveFrom: dateOnly(row.effective_from),
      effectiveTo: row.effective_to ? dateOnly(row.effective_to) : null,
      rate: typeof payload.rate === "number" ? payload.rate : Number.NaN,
    });
  }

  return {
    paygSchedule: requirePaygSchedule(
      mergePaygSchedules(schedules, await bundledPaygSchedules()),
      payDate,
    ),
    superRate: requireSuperRate(rates, payDate),
  };
}

/** 1 July on or before the date: the start of the Australian income year. */
export function incomeYearStart(isoDate: string): string {
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  return `${month >= 7 ? year : year - 1}-07-01`;
}

/**
 * Gross paid this income year for earning periods before `periodStart`, from approved and
 * locked runs. Schedule 15 picks the working holiday maker rate from this total.
 */
export async function loadPriorPaymentsThisIncomeYear(
  supabase: ServerClient,
  organizationId: string,
  employeeIds: string[],
  periodStart: string,
  payDate: string,
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (employeeIds.length === 0) return result;
  const { data: payruns, error: payrunError } = await supabase
    .from("payroll_payruns")
    .select("id")
    .eq("organization_id", organizationId)
    .in("status", ["approved", "locked"])
    .gte("pay_date", incomeYearStart(payDate))
    .lt("earning_period_end", periodStart);
  if (payrunError) throw new Error(payrunError.message);
  const payrunIds = (payruns ?? []).map((row) => row.id as string);
  if (payrunIds.length === 0) return result;
  const { data: items, error: itemError } = await supabase
    .from("payroll_payrun_items")
    .select("employee_id, gross_pay")
    .eq("organization_id", organizationId)
    .in("payrun_id", payrunIds)
    .in("employee_id", employeeIds);
  if (itemError) throw new Error(itemError.message);
  for (const item of items ?? []) {
    result.set(item.employee_id, (result.get(item.employee_id) ?? 0) + Number(item.gross_pay ?? 0));
  }
  return result;
}

/** Ordinary time earnings already paid this income year, for the maximum contribution base. */
export async function loadYearToDateOrdinaryTimeEarnings(
  supabase: ServerClient,
  organizationId: string,
  employeeIds: string[],
  periodStart: string,
  payDate: string,
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (employeeIds.length === 0) return result;
  const { data: payruns, error: payrunError } = await supabase
    .from("payroll_payruns")
    .select("id")
    .eq("organization_id", organizationId)
    .in("status", ["approved", "locked"])
    .gte("pay_date", incomeYearStart(payDate))
    .lt("earning_period_end", periodStart);
  if (payrunError) throw new Error(payrunError.message);
  const payrunIds = (payruns ?? []).map((row) => row.id as string);
  if (payrunIds.length === 0) return result;
  const { data: items, error: itemError } = await supabase
    .from("payroll_payrun_items")
    .select("employee_id, ordinary_time_earnings")
    .eq("organization_id", organizationId)
    .in("payrun_id", payrunIds)
    .in("employee_id", employeeIds);
  if (itemError) throw new Error(itemError.message);
  for (const item of items ?? []) {
    result.set(
      item.employee_id,
      (result.get(item.employee_id) ?? 0) + Number(item.ordinary_time_earnings ?? 0),
    );
  }
  return result;
}

export function isWorkingHolidayMakerScale(scale: string | null | undefined): boolean {
  return scale === "working_holiday_maker" || scale === "working_holiday_maker_no_tfn";
}

export async function australianPayInput(
  supabase: ServerClient,
  country: "MY" | "AU",
  payDate: string,
  profile: {
    tax_free_threshold?: boolean | null;
    study_loan?: boolean | null;
    payg_scale?: string | null;
  } | null,
  priorPaymentsThisIncomeYear?: number,
): Promise<AuPayInput | undefined> {
  if (country !== "AU") return undefined;
  const loaded = await loadAustralianStatutory(supabase, payDate);
  return {
    payDate,
    taxFreeThreshold: Boolean(profile?.tax_free_threshold),
    studyLoan: Boolean(profile?.study_loan),
    paygScale: paygScaleOrStandard(profile?.payg_scale),
    paygSchedule: loaded.paygSchedule,
    superRate: loaded.superRate,
    priorPaymentsThisIncomeYear,
  };
}
