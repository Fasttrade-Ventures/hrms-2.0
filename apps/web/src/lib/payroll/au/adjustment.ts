import { money, type EmployeePayrunResult, type PayrunLine } from "@hrms/domain";

import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type PaidForPeriod = {
  gross: number;
  net: number;
  paygWithholding: number;
  superGuarantee: number;
  ordinaryTimeEarnings: number;
  amountByCode: Map<string, number>;
};

const NO_STATUTORY_FLAGS = {
  isEpf: false,
  isSocso: false,
  isEis: false,
  isPcb: false,
  isHrdf: false,
} as const;

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

/** What approved and locked runs for the same earning period already paid each employee. */
export async function loadAuPaidForPeriod(
  supabase: ServerClient,
  organizationId: string,
  periodStart: string,
  periodEnd: string,
  excludePayrunId: string,
): Promise<Map<string, PaidForPeriod>> {
  const { data: payruns, error: payrunError } = await supabase
    .from("payroll_payruns")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("earning_period_start", periodStart)
    .eq("earning_period_end", periodEnd)
    .in("status", ["approved", "locked"])
    .neq("id", excludePayrunId);
  if (payrunError) throw new Error(payrunError.message);
  const result = new Map<string, PaidForPeriod>();
  const payrunIds = (payruns ?? []).map((row) => row.id as string);
  if (payrunIds.length === 0) return result;

  const { data: items, error: itemError } = await supabase
    .from("payroll_payrun_items")
    .select(
      `employee_id, gross_pay, net_pay, payg_withholding, super_guarantee, ordinary_time_earnings,
       payroll_item_components(amount, payroll_components(code))`,
    )
    .eq("organization_id", organizationId)
    .in("payrun_id", payrunIds);
  if (itemError) throw new Error(itemError.message);

  for (const item of items ?? []) {
    const paid = result.get(item.employee_id) ?? {
      gross: 0,
      net: 0,
      paygWithholding: 0,
      superGuarantee: 0,
      ordinaryTimeEarnings: 0,
      amountByCode: new Map<string, number>(),
    };
    paid.gross += Number(item.gross_pay ?? 0);
    paid.net += Number(item.net_pay ?? 0);
    paid.paygWithholding += Number(item.payg_withholding ?? 0);
    paid.superGuarantee += Number(item.super_guarantee ?? 0);
    paid.ordinaryTimeEarnings += Number(item.ordinary_time_earnings ?? 0);
    for (const row of item.payroll_item_components ?? []) {
      const code = one(row.payroll_components)?.code;
      if (!code) continue;
      paid.amountByCode.set(code, (paid.amountByCode.get(code) ?? 0) + Number(row.amount ?? 0));
    }
    result.set(item.employee_id, paid);
  }
  return result;
}

/** Component codes written from the result rather than from pay lines. */
const AU_RESULT_CODES = new Set([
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

/**
 * One line per code for the amount still owed. A code paid before but absent now becomes a
 * negative line so the run shows what is taken back.
 */
export function adjustmentLines(full: PayrunLine[], paid: PaidForPeriod | undefined): PayrunLine[] {
  const byCode = new Map<string, PayrunLine>();
  for (const line of full) {
    const existing = byCode.get(line.code);
    byCode.set(
      line.code,
      existing ? { ...existing, amount: existing.amount.add(line.amount) } : { ...line },
    );
  }
  for (const code of paid?.amountByCode.keys() ?? []) {
    if (!byCode.has(code) && !AU_RESULT_CODES.has(code)) {
      byCode.set(code, { code, amount: money(0), flags: { ...NO_STATUTORY_FLAGS } });
    }
  }
  return [...byCode.values()]
    .map((line) => ({
      ...line,
      amount: money(cents(line.amount.toNumber() - (paid?.amountByCode.get(line.code) ?? 0))),
    }))
    .filter((line) => !line.amount.eq(0));
}

/**
 * The full-period result less what was already paid. PAYG is withheld on the whole period's
 * earnings, so the difference is the extra tax due. Any amount taken back needs review first.
 */
export function adjustmentResult(
  full: EmployeePayrunResult,
  paid: PaidForPeriod | undefined,
): EmployeePayrunResult {
  const less = (value: EmployeePayrunResult["gross"], amount: number | undefined) =>
    money(cents(value.toNumber() - (amount ?? 0)));
  const gross = less(full.gross, paid?.gross);
  const net = less(full.net, paid?.net);
  const paygWithholding = less(full.paygWithholding, paid?.paygWithholding);
  const superGuarantee = less(full.superGuarantee, paid?.superGuarantee);
  const ordinaryTimeEarnings = less(full.ordinaryTimeEarnings, paid?.ordinaryTimeEarnings);
  const recovers = [gross, net, paygWithholding, superGuarantee].some((value) => value.lt(0));
  const anomalyFlags = full.anomalyFlags.filter((flag) => flag !== "negative_net");
  if (net.lt(0)) anomalyFlags.push("negative_net");
  if (recovers) anomalyFlags.push("adjustment_recovers_pay");
  return {
    ...full,
    gross,
    net,
    paygWithholding,
    superGuarantee,
    ordinaryTimeEarnings,
    anomalyFlags,
    requiresResolution: full.requiresResolution || recovers,
  };
}

export function isAdjustmentNeeded(result: EmployeePayrunResult, lines: PayrunLine[]): boolean {
  return (
    lines.length > 0 ||
    !result.gross.eq(0) ||
    !result.paygWithholding.eq(0) ||
    !result.superGuarantee.eq(0)
  );
}

/** Adds back what was already paid, so a draft adjustment can be recomputed after an edit. */
export function fullLinesFromAdjustment(
  adjustment: PayrunLine[],
  paid: PaidForPeriod | undefined,
): PayrunLine[] {
  const lines = adjustment.map((line) => ({
    ...line,
    amount: money(cents(line.amount.toNumber() + (paid?.amountByCode.get(line.code) ?? 0))),
  }));
  const present = new Set(adjustment.map((line) => line.code));
  for (const [code, amount] of paid?.amountByCode ?? []) {
    if (present.has(code) || AU_RESULT_CODES.has(code) || amount === 0) continue;
    lines.push({ code, amount: money(cents(amount)), flags: { ...NO_STATUTORY_FLAGS } });
  }
  return lines;
}
