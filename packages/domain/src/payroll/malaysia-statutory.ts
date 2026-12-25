import { ceilToNextRinggit, money, roundRinggit, type Money } from "../money";
import type { Citizenship } from "./citizenship";
import type { StatutoryRuleContext } from "./statutory-context";
import { DEFAULT_STATUTORY_RULES } from "./statutory-context";

export type EpfWageRounding = "none" | "ceil_rm50";

/** Legacy BukuHR rounding, kept for migration reconciliation only. Not an EPF Act method. */
export function epfContributableWage(gross: Money, rounding: EpfWageRounding): Money {
  if (rounding === "ceil_rm50") {
    return roundRinggit(gross.div(50).ceil().mul(50));
  }
  return gross;
}

export function epfEmployee(contributableWage: Money, ratePercent: number): Money {
  return ceilToNextRinggit(contributableWage.mul(ratePercent).div(100));
}

export function epfEmployer(contributableWage: Money, ratePercent: number): Money {
  return ceilToNextRinggit(contributableWage.mul(ratePercent).div(100));
}

/** EPF Act 1991 Third Schedule part (wages from October 2025). */
export type EpfSchedulePart = "A" | "C" | "E" | "F";

/** Whole years of age on `asOf`. */
export function ageOn(dateOfBirth: string, asOf: string): number {
  const [by, bm, bd] = dateOfBirth.slice(0, 10).split("-").map(Number) as [number, number, number];
  const [ry, rm, rd] = asOf.slice(0, 10).split("-").map(Number) as [number, number, number];
  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) age -= 1;
  return age;
}

/**
 * Age used for EPF/EIS rate changes: the new rate starts the month after the employee turns 60,
 * so age is taken on the last day of the previous month.
 */
export function statutoryAgeForMonth(dateOfBirth: string, asOf: string): number {
  const [y, m] = asOf.slice(0, 10).split("-").map(Number) as [number, number];
  const prev = new Date(Date.UTC(y, m - 1, 0));
  return ageOn(dateOfBirth, prev.toISOString().slice(0, 10));
}

export function epfSchedulePart(citizenship: Citizenship, age: number): EpfSchedulePart {
  if (citizenship === "foreign") return "F";
  if (age >= 60) return citizenship === "citizen" ? "E" : "C";
  return "A";
}

const EPF_PART_RATES: Record<Exclude<EpfSchedulePart, "F">, { low: [number, number]; high: [number, number] }> = {
  // [employer, employee]; low = wages up to RM5,000, high = above RM5,000
  A: { low: [13, 11], high: [12, 11] },
  C: { low: [6.5, 5.5], high: [6, 5.5] },
  E: { low: [4, 0], high: [4, 0] },
};

/**
 * Third Schedule amount. Up to RM5,000 wages fall into RM20 bands, RM5,000.01-RM20,000 into RM100
 * bands; the rate is applied to the band's upper limit and rounded up to the ringgit. Above RM20,000
 * the rate applies to the exact wage. `normalWage` is the wage excluding bonus: when it is RM5,000 or
 * less the employer keeps the lower-wage rate even if a bonus lifts the month above RM5,000.
 */
export function epfThirdSchedule(input: {
  wage: Money;
  part: EpfSchedulePart;
  normalWage?: Money;
  parts?: {
    A: { low: [number, number]; high: [number, number] };
    C: { low: [number, number]; high: [number, number] };
    E: { low: [number, number]; high: [number, number] };
  };
}): { employee: Money; employer: Money } {
  const wage = input.wage.toNumber();
  if (wage <= 10) return { employee: money(0), employer: money(0) };
  if (input.part === "F") {
    const amount = ceilToNextRinggit(input.wage.mul(2).div(100));
    return { employee: amount, employer: amount };
  }
  const rates = input.parts?.[input.part] ?? EPF_PART_RATES[input.part];
  let base: Money;
  let [er, ee] = rates.high;
  if (wage <= 5000) {
    base = money(Math.ceil(wage / 20) * 20);
    [er, ee] = rates.low;
  } else if (wage <= 20000) {
    base = money(Math.ceil(wage / 100) * 100);
  } else {
    base = input.wage;
  }
  if (wage > 5000 && input.normalWage && input.normalWage.lte(5000)) {
    er = rates.low[0];
  }
  return {
    employee: ceilToNextRinggit(base.mul(ee).div(100)),
    employer: ceilToNextRinggit(base.mul(er).div(100)),
  };
}

/** Official EIS amounts for the lowest bands, where the midpoint method does not match the table. */
const EIS_LOW_BANDS: Array<[number, number]> = [
  [30, 0.05],
  [50, 0.1],
  [70, 0.15],
  [100, 0.2],
  [140, 0.25],
  [200, 0.35],
];

/** EIS assumed wage from PERKESO SOCSO Cat 1 band midpoints. */
const SOCSO_BAND_CAPS = [
  30, 50, 70, 100, 140, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500,
  1600, 1700, 1800, 1900, 2000, 2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 2900, 3000, 3100, 3200,
  3300, 3400, 3500, 3600, 3700, 3800, 3900, 4000, 4100, 4200, 4300, 4400, 4500, 4600, 4700, 4800, 4900,
  5000, 5100, 5200, 5300, 5400, 5500, 5600, 5700, 5800, 5900, 6000,
];

function eisAssumedWage(wage: Money, rules: StatutoryRuleContext): Money {
  const w = Math.min(wage.toNumber(), rules.wageCeiling);
  if (w <= 0) return money(0);
  let prev = 0;
  for (const cap of SOCSO_BAND_CAPS) {
    if (w <= cap) return money((prev + cap) / 2);
    prev = cap;
  }
  return money((rules.wageCeiling - 50 + rules.wageCeiling) / 2);
}

function eisAmount(wage: Money, eligible: boolean, rate: number, rules: StatutoryRuleContext): Money {
  if (!eligible || wage.lte(0)) return money(0);
  if (rate === 0.002) {
    const low = EIS_LOW_BANDS.find(([cap]) => wage.lte(cap));
    if (low) return money(low[1]);
  }
  return eisAssumedWage(wage, rules).mul(rate).toDecimalPlaces(2);
}

export function eisEmployee(
  statutoryWageBase: Money,
  eligible: boolean,
  rules: StatutoryRuleContext = DEFAULT_STATUTORY_RULES,
): Money {
  return eisAmount(statutoryWageBase, eligible, rules.eisEmployeeRate, rules);
}

export function eisEmployer(
  statutoryWageBase: Money,
  eligible: boolean,
  rules: StatutoryRuleContext = DEFAULT_STATUTORY_RULES,
): Money {
  return eisAmount(statutoryWageBase, eligible, rules.eisEmployerRate, rules);
}

/**
 * Employment Insurance System Act 2017 coverage: ages 18 to under 60, Malaysian citizens and
 * permanent residents only. Workers who reach 57 without any prior contribution are also excluded,
 * which needs contribution history and is left to the `eis_eligible` profile flag.
 */
export function isEisCovered(input: {
  citizenship: Citizenship;
  age: number;
  profileEligible: boolean;
  domesticWorker?: boolean;
}): boolean {
  if (!input.profileEligible) return false;
  if (input.domesticWorker) return false;
  if (input.citizenship === "foreign") return false;
  return input.age >= 18 && input.age < 60;
}

/** LINDUNG 24 Jam employee contribution at 0.75% (1 Jun 2026 - 31 May 2028), by PERKESO wage band. */
const LINDUNG_BANDS_075: Array<[number, number]> = [
  [30, 0.2], [50, 0.3], [70, 0.5], [100, 0.65], [140, 0.9], [200, 1.25], [300, 1.85], [400, 2.65],
  [500, 3.35], [600, 4.15], [700, 4.85], [800, 5.65], [900, 6.35], [1000, 7.15], [1100, 7.85],
  [1200, 8.65], [1300, 9.35], [1400, 10.15], [1500, 10.85], [1600, 11.65], [1700, 12.35], [1800, 13.15],
  [1900, 13.85], [2000, 14.65], [2100, 15.35], [2200, 16.15], [2300, 16.85], [2400, 17.65], [2500, 18.35],
  [2600, 19.15], [2700, 19.85], [2800, 20.65], [2900, 21.35], [3000, 22.15], [3100, 22.85], [3200, 23.65],
  [3300, 24.35], [3400, 25.15], [3500, 25.85], [3600, 26.65], [3700, 27.35], [3800, 28.15], [3900, 28.85],
  [4000, 29.65], [4100, 30.35], [4200, 31.15], [4300, 31.85], [4400, 32.65], [4500, 33.35], [4600, 34.15],
  [4700, 34.85], [4800, 35.65], [4900, 36.35], [5000, 37.15], [5100, 37.85], [5200, 38.65], [5300, 39.35],
  [5400, 40.15], [5500, 40.85], [5600, 41.65], [5700, 42.35], [5800, 43.15], [5900, 43.85], [6000, 44.65],
];

export const LINDUNG_24_JAM_START = "2026-06-01";

/**
 * Whether LINDUNG 24 Jam applies (PERKESO FAQ v2.2, Jun 2026): every employee covered by Act 4 for
 * June 2026 wages; from July 2026 mandatory for foreign workers, and Malaysians are enrolled by default
 * unless they opted out through Portal Lindung Faedah. No age limit.
 */
export function isLindungCovered(input: { citizenship: Citizenship; optedOut: boolean; asOf: string }): boolean {
  if (input.asOf < LINDUNG_24_JAM_START) return false;
  if (input.asOf < "2026-07-01") return true;
  return input.citizenship === "foreign" || !input.optedOut;
}

/**
 * LINDUNG 24 Jam (Skim Bencana Kerja / SKBBK) employee-only contribution; there is no employer share.
 * From 1 Jun 2028 (1.00%) and 1 Jun 2031 (1.25%) the banded rate rises; until PERKESO publishes those
 * tables the 0.75% table is scaled by band midpoint.
 */
export function lindungEmployeeContribution(wage: Money, asOf: string): Money {
  if (asOf < LINDUNG_24_JAM_START || wage.lte(0)) return money(0);
  const w = Math.min(wage.toNumber(), 6000);
  const index = LINDUNG_BANDS_075.findIndex(([cap]) => w <= cap);
  const [cap, amount] = LINDUNG_BANDS_075[index === -1 ? LINDUNG_BANDS_075.length - 1 : index]!;
  if (asOf < "2028-06-01") return money(amount);
  const prevCap = index > 0 ? LINDUNG_BANDS_075[index - 1]![0] : 0;
  const rate = asOf < "2031-06-01" ? 0.01 : 0.0125;
  return money((prevCap + cap) / 2).mul(rate).mul(20).ceil().div(20);
}

/** HRD Corp levy: Malaysian employees only, rounded to the sen. */
export function hrdfLevy(levyWage: Money, rate: number, citizenship: Citizenship): Money {
  if (citizenship === "foreign" || levyWage.lte(0)) return money(0);
  return levyWage.mul(rate).toDecimalPlaces(2);
}

/**
 * PSMB Act 2001 (First Schedule, as extended from 1 March 2021): employers with 10 or more Malaysian
 * employees pay 1%, those with 5 to 9 pay 0.5%. Below 5 registration is voluntary (null).
 */
export function hrdfRequiredRate(malaysianHeadcount: number): number | null {
  if (malaysianHeadcount >= 10) return 0.01;
  if (malaysianHeadcount >= 5) return 0.005;
  return null;
}

/** Branch HRD Corp settings that fall short of the rate the Malaysian headcount requires. */
export function hrdfLevyIssues(
  malaysianHeadcount: number,
  branches: Array<{ name: string; hrdfEnabled: boolean; hrdfRate: number }>,
): string[] {
  const required = hrdfRequiredRate(malaysianHeadcount);
  if (required === null) return [];
  const percent = `${required * 100}%`;
  return branches.flatMap((branch) => {
    if (!branch.hrdfEnabled) {
      return [`${branch.name}: HRD Corp levy is off, but ${malaysianHeadcount} Malaysian employees require ${percent}.`];
    }
    if (branch.hrdfRate + 1e-9 < required) {
      return [`${branch.name}: HRD Corp levy is ${branch.hrdfRate * 100}%, below the ${percent} required for ${malaysianHeadcount} Malaysian employees.`];
    }
    return [];
  });
}

