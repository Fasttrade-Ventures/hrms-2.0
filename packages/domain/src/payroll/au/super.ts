import { money, roundCents } from "../../money";

export type SuperRateRow = {
  effectiveFrom: string;
  effectiveTo: string | null;
  rate: number;
};

export function requireSuperRate(rows: SuperRateRow[], payDate: string): number {
  const matches = rows
    .filter((row) => {
      if (row.effectiveFrom > payDate) return false;
      if (row.effectiveTo === null) return true;
      return payDate <= row.effectiveTo;
    })
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const row = matches[0];
  if (!row) throw new Error(`Super guarantee rate is not loaded for ${payDate}.`);
  if (!(row.rate > 0 && row.rate <= 0.2)) throw new Error("Super guarantee rate is not usable.");
  return row.rate;
}

export function superGuaranteeAmount(ordinaryTimeEarnings: number, rate: number): number {
  return roundCents(money(ordinaryTimeEarnings).mul(rate)).toNumber();
}

/** ATO maximum contribution base for 2026–27. Earlier years are not bundled. */
export const AU_MAX_CONTRIBUTION_BASE_2026_27 = 270_830;

/**
 * Super is payable only on qualifying earnings up to the annual maximum contribution base.
 * `yearToDateOrdinaryTimeEarnings` is the amount already paid this income year, before this pay.
 */
export function superGuaranteeWithAnnualCap(input: {
  ordinaryTimeEarnings: number;
  rate: number;
  yearToDateOrdinaryTimeEarnings?: number;
  maximumContributionBase?: number;
}): number {
  const cap = input.maximumContributionBase ?? AU_MAX_CONTRIBUTION_BASE_2026_27;
  const already = Math.max(0, input.yearToDateOrdinaryTimeEarnings ?? 0);
  const remaining = Math.max(0, cap - already);
  const payable = Math.min(Math.max(0, input.ordinaryTimeEarnings), remaining);
  return superGuaranteeAmount(payable, input.rate);
}

/** Payday Super: contributions must reach the fund within 7 business days after payday. */
export function paydaySuperDueDate(payDate: string): string {
  const [year, month, day] = payDate.slice(0, 10).split("-").map(Number);
  const cursor = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  let left = 7;
  while (left > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  return cursor.toISOString().slice(0, 10);
}
