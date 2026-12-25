/**
 * Builds the bundled Australian PAYG schedule and award packs from official figures.
 *
 * Usage:
 *   pnpm exec tsx scripts/build-au-bundled-packs.ts
 *
 * PAYG: ATO Schedule 1 (NAT 1004) and Schedule 8 (NAT 3539), payments from 1 July 2026.
 * Awards: Fair Work Commission Annual Wage Review 2026 wage determinations,
 * first full pay period on or after 1 July 2026.
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";

type Coefficient = { lessThan: number | null; a: number; b: number };

const OUT_DIR = path.resolve(__dirname, "../apps/web/src/lib/payroll/au/bundled");
const MAX_WEEKLY_EARNINGS = 10_000;

const SCHEDULE_1_URL =
  "https://www.ato.gov.au/tax-rates-and-codes/payg-withholding-schedule-1-statement-of-formulas-for-calculating-amounts-to-be-withheld/coefficients-to-use-in-formulas-for-withholding-from-weekly-payments";
const SCHEDULE_8_URL =
  "https://www.ato.gov.au/tax-rates-and-codes/schedule-8-statement-of-formulas-for-calculating-study-and-training-support-loans-components";

const SCALE_1_NO_TAX_FREE_THRESHOLD: Coefficient[] = [
  { lessThan: 188, a: 0.15, b: 0.15 },
  { lessThan: 371, a: 0.2084, b: 11.0185 },
  { lessThan: 515, a: 0.179, b: 0.1066 },
  { lessThan: 932, a: 0.3227, b: 74.1674 },
  { lessThan: 2246, a: 0.32, b: 71.6508 },
  { lessThan: 3303, a: 0.39, b: 228.8816 },
  { lessThan: null, a: 0.47, b: 493.1893 },
];

const SCALE_2_TAX_FREE_THRESHOLD: Coefficient[] = [
  { lessThan: 362, a: 0, b: 0 },
  { lessThan: 538, a: 0.15, b: 54.3462 },
  { lessThan: 673, a: 0.25, b: 108.2135 },
  { lessThan: 721, a: 0.17, b: 54.3473 },
  { lessThan: 865, a: 0.179, b: 60.8377 },
  { lessThan: 1282, a: 0.3227, b: 185.1935 },
  { lessThan: 2596, a: 0.32, b: 181.7319 },
  { lessThan: 3653, a: 0.39, b: 363.4627 },
  { lessThan: null, a: 0.47, b: 655.7704 },
];

const STSL_TAX_FREE_THRESHOLD: Coefficient[] = [
  { lessThan: 1337, a: 0, b: 0 },
  { lessThan: 2494, a: 0.15, b: 200.5615 },
  { lessThan: 3577, a: 0.17, b: 250.4527 },
  { lessThan: null, a: 0.1, b: 0 },
];

const STSL_NO_TAX_FREE_THRESHOLD: Coefficient[] = [
  { lessThan: 987, a: 0, b: 0 },
  { lessThan: 2144, a: 0.15, b: 148.0615 },
  { lessThan: 2727, a: 0.17, b: 190.9527 },
  { lessThan: null, a: 0.1, b: 0 },
];

/** Weekly withholding in whole dollars: y = a·x − b, x = whole dollars + 99c, rounded half up. */
function weeklyAmount(coefficients: Coefficient[], wholeDollars: number): number {
  const row = coefficients.find((c) => c.lessThan === null || wholeDollars < c.lessThan);
  if (!row) throw new Error(`No coefficient for ${wholeDollars}.`);
  const a = Math.round(row.a * 10_000);
  const b = Math.round(row.b * 10_000);
  const x = wholeDollars * 100 + 99;
  const scaled = a * x - b * 100;
  if (scaled <= 0) return 0;
  return Math.floor((scaled + 500_000) / 1_000_000);
}

type Band = { upTo: number; withholding: number };

function mergeBands(rows: Band[]): Band[] {
  const merged: Band[] = [];
  for (const row of rows) {
    const last = merged[merged.length - 1];
    if (last && last.withholding === row.withholding) {
      last.upTo = row.upTo;
    } else {
      merged.push({ ...row });
    }
  }
  return merged;
}

function cents(value: number): number {
  return Math.round(value) / 100;
}

function weeklyBands(coefficients: Coefficient[]): Band[] {
  const rows: Band[] = [];
  for (let w = 0; w <= MAX_WEEKLY_EARNINGS; w += 1) {
    rows.push({ upTo: cents(w * 100 + 99), withholding: weeklyAmount(coefficients, w) });
  }
  return mergeBands(rows);
}

/** Fortnightly: half the earnings, ignore cents, then double the weekly amount. */
function fortnightlyBands(coefficients: Coefficient[]): Band[] {
  const rows: Band[] = [];
  for (let w = 0; w <= MAX_WEEKLY_EARNINGS; w += 1) {
    rows.push({ upTo: cents(w * 200 + 199), withholding: weeklyAmount(coefficients, w) * 2 });
  }
  return mergeBands(rows);
}

/** Monthly: add 1c to amounts ending in 33c, ×3 ÷13, ignore cents; weekly amount ×13 ÷3 rounded. */
function monthlyWeeklyDollars(monthlyCents: number): number {
  const adjusted = monthlyCents % 100 === 33 ? monthlyCents + 1 : monthlyCents;
  return Math.floor((adjusted * 3) / 1300);
}

function monthlyBands(coefficients: Coefficient[]): Band[] {
  const rows: Band[] = [];
  for (let w = 0; w <= MAX_WEEKLY_EARNINGS; w += 1) {
    let top = Math.ceil(((w + 1) * 1300) / 3);
    while (monthlyWeeklyDollars(top) > w) top -= 1;
    const weekly = weeklyAmount(coefficients, w);
    rows.push({ upTo: cents(top), withholding: Math.floor((weekly * 13 * 2 + 3) / 6) });
  }
  return mergeBands(rows);
}

function withChecksum<T extends Record<string, unknown>>(payload: T): T & { checksum: string } {
  const checksum = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  return { ...payload, checksum };
}

function buildPaygSchedule() {
  const payload = {
    sourceUrl: SCHEDULE_1_URL,
    studyLoanSourceUrl: SCHEDULE_8_URL,
    effectiveFrom: "2026-07-01",
    effectiveTo: "2027-06-30",
    weekly: {
      withTaxFreeThreshold: weeklyBands(SCALE_2_TAX_FREE_THRESHOLD),
      noTaxFreeThreshold: weeklyBands(SCALE_1_NO_TAX_FREE_THRESHOLD),
    },
    biweekly: {
      withTaxFreeThreshold: fortnightlyBands(SCALE_2_TAX_FREE_THRESHOLD),
      noTaxFreeThreshold: fortnightlyBands(SCALE_1_NO_TAX_FREE_THRESHOLD),
    },
    monthly: {
      withTaxFreeThreshold: monthlyBands(SCALE_2_TAX_FREE_THRESHOLD),
      noTaxFreeThreshold: monthlyBands(SCALE_1_NO_TAX_FREE_THRESHOLD),
    },
    studyLoanWeeklyExtra: weeklyBands(STSL_TAX_FREE_THRESHOLD),
    studyLoanBiweeklyExtra: fortnightlyBands(STSL_TAX_FREE_THRESHOLD),
    studyLoanMonthlyExtra: monthlyBands(STSL_TAX_FREE_THRESHOLD),
    studyLoanNoTaxFreeThreshold: {
      weekly: weeklyBands(STSL_NO_TAX_FREE_THRESHOLD),
      biweekly: fortnightlyBands(STSL_NO_TAX_FREE_THRESHOLD),
      monthly: monthlyBands(STSL_NO_TAX_FREE_THRESHOLD),
    },
  };
  return withChecksum(payload);
}

const WEEKEND_AND_HOLIDAY = (saturday: number, sunday: number, publicHoliday: number) => [
  { code: "saturday_penalty", multiplier: saturday },
  { code: "sunday_penalty", multiplier: sunday },
  { code: "public_holiday_penalty", multiplier: publicHoliday },
];

const AWARD_PACKS = [
  {
    file: "ma000002-2026-07-01.json",
    payload: {
      id: "MA000002",
      name: "Clerks—Private Sector Award 2020 [MA000002]",
      sourceUrl: "https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799283.pdf",
      effectiveFrom: "2026-07-01",
      ordinaryHoursPerWeek: 38,
      classifications: [
        { code: "L1Y1", name: "Level 1—Year 1", hourlyRate: 26.97 },
        { code: "L1Y2", name: "Level 1—Year 2", hourlyRate: 28.24 },
        { code: "L1Y3", name: "Level 1—Year 3", hourlyRate: 29.11 },
        { code: "L2Y1", name: "Level 2—Year 1", hourlyRate: 29.45 },
        { code: "L2Y2", name: "Level 2—Year 2", hourlyRate: 30.0 },
        { code: "L3", name: "Level 3", hourlyRate: 31.11 },
        {
          code: "CC_PCCS",
          name: "Call centre principal customer contact specialist",
          hourlyRate: 31.33,
        },
        { code: "L4", name: "Level 4", hourlyRate: 32.67 },
        { code: "L5", name: "Level 5", hourlyRate: 33.99 },
        { code: "CC_TA", name: "Call centre technical associate", hourlyRate: 37.24 },
      ],
      casualLoadingRate: 0.25,
      casualLoadingAppliesTo: "ordinary_only",
      overtime: [
        { afterHours: 0, multiplier: 1.5 },
        { afterHours: 2, multiplier: 2 },
      ],
      penalties: WEEKEND_AND_HOLIDAY(1.25, 2, 2.5),
      allowances: [],
      minimumEngagementHours: 3,
    },
  },
  {
    file: "ma000004-2026-07-01.json",
    payload: {
      id: "MA000004",
      name: "General Retail Industry Award 2020 [MA000004]",
      sourceUrl: "https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799285.pdf",
      effectiveFrom: "2026-07-01",
      ordinaryHoursPerWeek: 38,
      classifications: [
        { code: "RE1", name: "Retail Employee Level 1", hourlyRate: 27.81 },
        { code: "RE2", name: "Retail Employee Level 2", hourlyRate: 28.45 },
        { code: "RE3", name: "Retail Employee Level 3", hourlyRate: 28.89 },
        { code: "RE4", name: "Retail Employee Level 4", hourlyRate: 29.45 },
        { code: "RE5", name: "Retail Employee Level 5", hourlyRate: 30.66 },
        { code: "RE6", name: "Retail Employee Level 6", hourlyRate: 31.11 },
        { code: "RE7", name: "Retail Employee Level 7", hourlyRate: 32.67 },
        { code: "RE8", name: "Retail Employee Level 8", hourlyRate: 33.99 },
      ],
      casualLoadingRate: 0.25,
      casualLoadingAppliesTo: "ordinary_only",
      overtime: [
        { afterHours: 0, multiplier: 1.5 },
        { afterHours: 3, multiplier: 2 },
      ],
      penalties: [
        { code: "evening_penalty", multiplier: 1.25, fromMinutes: 18 * 60, toMinutes: 24 * 60 },
        ...WEEKEND_AND_HOLIDAY(1.25, 1.5, 2.25),
      ],
      allowances: [],
      minimumEngagementHours: 3,
    },
  },
  {
    file: "ma000009-2026-07-01.json",
    payload: {
      id: "MA000009",
      name: "Hospitality Industry (General) Award 2020 [MA000009]",
      sourceUrl: "https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799290.pdf",
      effectiveFrom: "2026-07-01",
      ordinaryHoursPerWeek: 38,
      classifications: [
        { code: "INTRO", name: "Introductory level", hourlyRate: 25.74 },
        { code: "L1", name: "Level 1", hourlyRate: 26.44 },
        { code: "L2", name: "Level 2", hourlyRate: 27.08 },
        { code: "L3", name: "Level 3", hourlyRate: 27.97 },
        { code: "L4", name: "Level 4", hourlyRate: 29.45 },
        { code: "L5", name: "Level 5", hourlyRate: 31.3 },
        { code: "L6", name: "Level 6", hourlyRate: 32.13 },
      ],
      casualLoadingRate: 0.25,
      casualLoadingAppliesTo: "ordinary_only",
      overtime: [
        { afterHours: 0, multiplier: 1.5 },
        { afterHours: 2, multiplier: 2 },
      ],
      penalties: WEEKEND_AND_HOLIDAY(1.25, 1.5, 2.25),
      allowances: [],
      minimumEngagementHours: 2,
    },
  },
];

function main() {
  const checksums: Record<string, string> = {};
  const write = (file: string, body: string) => {
    writeFileSync(path.join(OUT_DIR, file), body);
    checksums[file] = createHash("sha256").update(body).digest("hex");
  };

  write("ato-payg-2026-07-01.json", JSON.stringify(buildPaygSchedule()));
  for (const pack of AWARD_PACKS) {
    write(pack.file, `${JSON.stringify(withChecksum(pack.payload), null, 2)}\n`);
  }
  writeFileSync(path.join(OUT_DIR, "checksums.json"), `${JSON.stringify(checksums, null, 2)}\n`);
  console.log(checksums);
}

main();
