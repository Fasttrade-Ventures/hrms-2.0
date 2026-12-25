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

export async function australianPayInput(
  supabase: ServerClient,
  country: "MY" | "AU",
  payDate: string,
  profile: {
    tax_free_threshold?: boolean | null;
    study_loan?: boolean | null;
    payg_scale?: string | null;
  } | null,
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
  };
}
