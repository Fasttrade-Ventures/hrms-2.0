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
