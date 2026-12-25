import Decimal from "decimal.js";

import { money, type Money } from "../money";
import { remainingPeriodsInYear, type PayFrequency } from "./ytd";

/**
 * Monthly Tax Deduction (PCB/MTD) by LHDN's computerised calculation method:
 * "Specification for Monthly Tax Deduction (MTD) Calculations Using Computerised Calculation" for 2026
 * and 2027 (Budget 2027: new bands and RM12,000 individual relief from YA2027).
 *
 * MTD = [(P - M) x R + B - (Z + X)] / (n + 1)
 * P   = sum(Y - K) + (Y1 - K1) + (Y2 - K2) x n + (Yt - Kt) - (D + S + QC + sum(LP) + LP1)
 */

export type Tp1Reliefs = {
  /** Spouse relief S (RM4,000 when the spouse has no income). */
  spouse: Money;
  /** Child relief QC. */
  children: Money;
  /** Other TP1 deductions claimed this year (sum LP + LP1). */
  other: Money;
  /** Zakat paid outside payroll this year and declared on TP1. */
  zakatAnnual: Money;
};

export type PcbYtd = {
  /** Taxable remuneration paid earlier this year (sum Y, normal and additional). */
  gross: Money;
  /** EPF employee contributions paid earlier this year (sum K). */
  epf: Money;
  /** MTD deducted earlier this year (X). */
  pcb: Money;
  socso?: Money;
  eis?: Money;
  /** Zakat deducted through payroll earlier this year. */
  zakat?: Money;
};

/** 1 = single; 2 = married, spouse not working; 3 = married with working spouse, divorced, widowed, or single with a child. */
export type PcbCategory = 1 | 2 | 3;

export type PcbMtdInput = {
  frequency: PayFrequency;
  /** Normal remuneration this period (Y1). */
  periodGross: Money;
  /** EPF employee contribution on normal remuneration (K1). */
  periodEpf: Money;
  /** Additional remuneration this period: bonus, arrears, commission (Yt). */
  periodAdditional?: Money;
  /** EPF employee contribution on additional remuneration (Kt). */
  periodAdditionalEpf?: Money;
  periodSocso?: Money;
  periodEis?: Money;
  /** Zakat deducted through payroll this period. */
  zakatCurrent?: Money;
  tp1: Tp1Reliefs;
  ytd: PcbYtd;
  asOf: string;
  category?: PcbCategory;
  /** Defaults to resident. Non-residents pay a flat 30%. */
  resident?: boolean;
  ceil5Sen?: boolean;
  /** REP, IRDA knowledge worker, or approved C-suite: 15% of chargeable income. */
  specialScheme?: "rep" | "knowledge_worker" | "c_suite" | null;
  /** Optional pack tables; omitted uses the built-in YA2026 / YA2027 tables. */
  table?: Array<[number, number, number, number]>;
  individualRelief?: number;
};

export type PcbMtdBreakdown = {
  /** MTD on normal remuneration after the current zakat offset. */
  normal: Money;
  additional: Money;
  total: Money;
};

const EPF_RELIEF_CAP = 4000;
const SOCSO_EIS_RELIEF_CAP = 350;
const MINIMUM_MTD = 10;

type TaxTable = Array<[number, number, number, number]>;

/** LHDN Table 1: [M, R, B for categories 1 & 3, B for category 2]. */
const TABLE_1_YA2026: TaxTable = [
  [5000, 0.01, -400, -800],
  [20000, 0.03, -250, -650],
  [35000, 0.06, 600, 600],
  [50000, 0.11, 1500, 1500],
  [70000, 0.19, 3700, 3700],
  [100000, 0.25, 9400, 9400],
  [400000, 0.26, 84400, 84400],
  [600000, 0.28, 136400, 136400],
  [2000000, 0.3, 528400, 528400],
];

const TABLE_1_YA2027: TaxTable = [
  [5000, 0.01, -400, -800],
  [20000, 0.03, -250, -650],
  [35000, 0.06, 600, 600],
  [50000, 0.11, 1500, 1500],
  [70000, 0.18, 3700, 3700],
  [100000, 0.24, 9100, 9100],
  [150000, 0.25, 21100, 21100],
  [400000, 0.26, 83600, 83600],
  [600000, 0.28, 135600, 135600],
  [1000000, 0.3, 247600, 247600],
];

/** Year of assessment parameters: tax table and individual relief D. */
export function pcbYearParameters(asOf: string): { table: TaxTable; individualRelief: number } {
  return Number(asOf.slice(0, 4)) >= 2027
    ? { table: TABLE_1_YA2027, individualRelief: 12000 }
    : { table: TABLE_1_YA2026, individualRelief: 9000 };
}

const trunc2 = (value: Money) => value.toDecimalPlaces(2, Decimal.ROUND_DOWN);
const ceil5 = (value: Money) => value.mul(20).ceil().div(20);
const max0 = (value: Money) => (value.lt(0) ? money(0) : value);
const min = (a: Money, b: Money) => (a.lt(b) ? a : b);

function taxOnChargeable(P: Money, category: PcbCategory, table: TaxTable): Money {
  if (P.lte(5000)) return money(0);
  let row = table[0]!;
  for (const candidate of table) if (P.gt(candidate[0])) row = candidate;
  const [M, R, B13, B2] = row;
  return P.sub(M).mul(R).add(category === 2 ? B2 : B13);
}

/** REP / knowledge worker / C-suite: 15% of P, with the RM400 / RM800 rebate when P ≤ RM35,000 except C-suite. */
function taxForScheme(
  P: Money,
  category: PcbCategory,
  table: TaxTable,
  scheme: PcbMtdInput["specialScheme"],
): Money {
  if (!scheme) return taxOnChargeable(P, category, table);
  const rebate =
    scheme !== "c_suite" && P.lte(35000) ? money(category === 2 ? 800 : 400) : money(0);
  return P.mul(0.15).sub(rebate);
}

export function pcbMtdBreakdown(input: PcbMtdInput): PcbMtdBreakdown {
  const roundUp = input.ceil5Sen === false ? (value: Money) => value : ceil5;
  const Y1 = input.periodGross;
  const Yt = input.periodAdditional ?? money(0);

  if (input.resident === false) {
    const total = roundUp(trunc2(Y1.add(Yt).mul(0.3)));
    return { normal: total, additional: money(0), total };
  }

  const category = input.category ?? 1;
  const defaults = pcbYearParameters(input.asOf);
  const table = input.table ?? defaults.table;
  const individualRelief = input.individualRelief ?? defaults.individualRelief;
  const n = Math.max(0, remainingPeriodsInYear(input.frequency, input.asOf) - 1);
  const capRemaining = (used: Money) => max0(money(EPF_RELIEF_CAP).sub(used));

  const K = min(input.ytd.epf, money(EPF_RELIEF_CAP));
  const K1 = min(input.periodEpf, capRemaining(K));
  const KtRaw = input.periodAdditionalEpf ?? money(0);
  const Kt = min(KtRaw, capRemaining(K.add(K1)));
  const K2 = (kt: Money) =>
    n > 0 ? min(input.periodEpf, trunc2(capRemaining(K.add(K1).add(kt)).div(n))) : money(0);

  const socsoEisYtd = (input.ytd.socso ?? money(0)).add(input.ytd.eis ?? money(0));
  const socsoEisCurrent = (input.periodSocso ?? money(0)).add(input.periodEis ?? money(0));
  const socsoEisRelief = min(socsoEisYtd.add(socsoEisCurrent), money(SOCSO_EIS_RELIEF_CAP));
  const children = category === 1 ? money(0) : input.tp1.children;
  const spouse = category === 2 ? input.tp1.spouse : money(0);
  const reliefs = money(individualRelief).add(spouse).add(children).add(input.tp1.other).add(socsoEisRelief);

  const priorNet = input.ytd.gross.sub(K);
  const X = input.ytd.pcb;
  const Z = (input.ytd.zakat ?? money(0)).add(input.tp1.zakatAnnual);

  const pNormal = trunc2(priorNet.add(Y1.sub(K1)).add(Y1.sub(K2(money(0))).mul(n)).sub(reliefs));
  const taxNormal = taxForScheme(max0(pNormal), category, table, input.specialScheme);
  const mtdNormalRaw = max0(trunc2(taxNormal.sub(Z.add(X)).div(n + 1)));
  let normalBeforeZakat = roundUp(mtdNormalRaw);
  if (normalBeforeZakat.lt(MINIMUM_MTD)) normalBeforeZakat = money(0);
  const normal = max0(normalBeforeZakat.sub(input.zakatCurrent ?? money(0)));

  if (Yt.lte(0)) return { normal, additional: money(0), total: normal };

  const pFull = trunc2(
    priorNet.add(Y1.sub(K1)).add(Y1.sub(K2(Kt)).mul(n)).add(Yt.sub(Kt)).sub(reliefs),
  );
  const totalTax = trunc2(taxForScheme(max0(pFull), category, table, input.specialScheme));
  const mtdForYear = X.add(normalBeforeZakat.mul(n + 1));
  let additional = roundUp(max0(totalTax.sub(mtdForYear.add(Z))));
  if (additional.lt(MINIMUM_MTD)) additional = money(0);

  return { normal, additional, total: normal.add(additional) };
}

export function pcbMtdFull(input: PcbMtdInput): Money {
  return pcbMtdBreakdown(input).total;
}
