/**
 * Builds the bundled Australian PAYG schedule and award packs from official figures.
 *
 * Usage:
 *   pnpm exec tsx scripts/build-au-bundled-packs.ts
 *
 * PAYG: ATO Schedule 1 (NAT 1004), Schedule 8 (NAT 3539) and Schedule 15 (working holiday
 * makers), payments from 1 July 2026.
 * Awards: Fair Work Commission Annual Wage Review 2026 wage determinations,
 * first full pay period on or after 1 July 2026. Casual penalty rates are the full-time
 * multiplier plus the casual loading, as in each determination's casual rate tables.
 * Overtime and annual leave loading: the consolidated award at `clauseSourceUrl` (Clerks cl 21.4
 * and 32.3, Retail Table 11 and cl 28.3, Hospitality cl 28 and 30.3).
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";

type Coefficient = { lessThan: number | null; a: number; b: number };

const OUT_DIR = path.resolve(__dirname, "../apps/web/src/lib/payroll/au/bundled");

const SCHEDULE_1_URL =
  "https://www.ato.gov.au/tax-rates-and-codes/payg-withholding-schedule-1-statement-of-formulas-for-calculating-amounts-to-be-withheld/coefficients-to-use-in-formulas-for-withholding-from-weekly-payments";
const SCHEDULE_8_URL =
  "https://www.ato.gov.au/tax-rates-and-codes/schedule-8-statement-of-formulas-for-calculating-study-and-training-support-loans-components";

const SCHEDULE_15_URL =
  "https://www.ato.gov.au/tax-rates-and-codes/schedule-15-tax-table-for-working-holiday-makers";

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

const SCALE_3_FOREIGN_RESIDENT: Coefficient[] = [
  { lessThan: 2596, a: 0.3, b: 0.3 },
  { lessThan: 3653, a: 0.37, b: 181.7308 },
  { lessThan: null, a: 0.45, b: 474.0385 },
];

const SCALE_5_FULL_MEDICARE_EXEMPTION: Coefficient[] = [
  { lessThan: 362, a: 0, b: 0 },
  { lessThan: 721, a: 0.15, b: 54.3462 },
  { lessThan: 865, a: 0.159, b: 60.8365 },
  { lessThan: 1282, a: 0.3027, b: 185.1923 },
  { lessThan: 2596, a: 0.3, b: 181.7308 },
  { lessThan: 3653, a: 0.37, b: 363.4615 },
  { lessThan: null, a: 0.45, b: 655.7692 },
];

const SCALE_6_HALF_MEDICARE_EXEMPTION: Coefficient[] = [
  { lessThan: 362, a: 0, b: 0 },
  { lessThan: 721, a: 0.15, b: 54.3462 },
  { lessThan: 865, a: 0.159, b: 60.8365 },
  { lessThan: 908, a: 0.3027, b: 185.1923 },
  { lessThan: 1135, a: 0.3527, b: 230.6135 },
  { lessThan: 1282, a: 0.3127, b: 185.1923 },
  { lessThan: 2596, a: 0.31, b: 181.7308 },
  { lessThan: 3653, a: 0.38, b: 363.4615 },
  { lessThan: null, a: 0.46, b: 655.7692 },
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
    formulas: {
      scales: {
        no_tax_free_threshold: SCALE_1_NO_TAX_FREE_THRESHOLD,
        tax_free_threshold: SCALE_2_TAX_FREE_THRESHOLD,
        foreign_resident: SCALE_3_FOREIGN_RESIDENT,
        full_medicare_exemption: SCALE_5_FULL_MEDICARE_EXEMPTION,
        half_medicare_exemption: SCALE_6_HALF_MEDICARE_EXEMPTION,
      },
      studyLoan: {
        taxFreeThreshold: STSL_TAX_FREE_THRESHOLD,
        noTaxFreeThreshold: STSL_NO_TAX_FREE_THRESHOLD,
      },
      noTfnRate: { resident: 0.47, foreignResident: 0.45 },
      workingHolidayMaker: {
        sourceUrl: SCHEDULE_15_URL,
        rates: [
          { priorPaymentsBelow: 45_001, rate: 0.15 },
          { priorPaymentsBelow: 135_001, rate: 0.3 },
          { priorPaymentsBelow: 190_001, rate: 0.37 },
          { priorPaymentsBelow: null, rate: 0.45 },
        ],
        noTfnRate: 0.45,
      },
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
      clauseSourceUrl: "https://www.fwc.gov.au/documents/modern_awards/pdf/ma000002.pdf",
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
      casualOvertimeIncludesLoading: true,
      annualLeaveLoading: 0.175,
      overtime: [
        { afterHours: 0, multiplier: 1.5 },
        { afterHours: 2, multiplier: 2 },
      ],
      overtimeOnDay: { sunday: 2, publicHoliday: 2.5 },
      penalties: WEEKEND_AND_HOLIDAY(1.25, 2, 2.5),
      allowances: [
        { code: "first_aid", name: "First aid allowance", amount: 16.79, ordinaryTime: true, taxable: true },
        { code: "laundry_ft", name: "Laundry allowance", amount: 3.64, ordinaryTime: false, taxable: true },
        { code: "meal_ot", name: "Meal allowance", amount: 20.75, ordinaryTime: false, taxable: true },
      ],
      minimumEngagementHours: 3,
      publicHolidayMinimumHours: 4,
    },
  },
  {
    file: "ma000004-2026-07-01.json",
    payload: {
      id: "MA000004",
      name: "General Retail Industry Award 2020 [MA000004]",
      sourceUrl: "https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799285.pdf",
      clauseSourceUrl: "https://www.fwc.gov.au/documents/modern_awards/pdf/ma000004.pdf",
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
      casualOvertimeIncludesLoading: true,
      annualLeaveLoading: 0.175,
      overtime: [
        { afterHours: 0, multiplier: 1.5 },
        { afterHours: 3, multiplier: 2 },
      ],
      overtimeOnDay: { sunday: 2, publicHoliday: 2.5 },
      penalties: [
        { code: "evening_penalty", multiplier: 1.25, fromMinutes: 18 * 60, toMinutes: 24 * 60 },
        ...WEEKEND_AND_HOLIDAY(1.25, 1.5, 2.25),
      ],
      allowances: [
        { code: "first_aid", name: "First aid allowance", amount: 14.55, ordinaryTime: true, taxable: true },
        { code: "laundry_ft", name: "Laundry allowance", amount: 6.42, ordinaryTime: false, taxable: true },
        { code: "meal_ot", name: "Meal allowance", amount: 24.56, ordinaryTime: false, taxable: true },
      ],
      minimumEngagementHours: 3,
    },
  },
  {
    file: "ma000009-2026-07-01.json",
    payload: {
      id: "MA000009",
      name: "Hospitality Industry (General) Award 2020 [MA000009]",
      sourceUrl: "https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799290.pdf",
      clauseSourceUrl: "https://www.fwc.gov.au/documents/awards/word/ma000009.docx",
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
      annualLeaveLoading: 0.175,
      overtime: [
        { afterHours: 0, multiplier: 1.5 },
        { afterHours: 2, multiplier: 2 },
      ],
      overtimeOnDay: { saturday: 2, sunday: 2, publicHoliday: 2.25 },
      penalties: [
        { code: "evening_penalty", amountPerHour: 2.95, fromMinutes: 19 * 60, toMinutes: 24 * 60 },
        { code: "night_penalty", amountPerHour: 4.42, fromMinutes: 0, toMinutes: 7 * 60 },
        ...WEEKEND_AND_HOLIDAY(1.25, 1.5, 2.25),
      ],
      allowances: [
        { code: "meal_ot", name: "Meal allowance", amount: 17.42, ordinaryTime: false, taxable: true },
        { code: "laundry_ft", name: "Laundry allowance", amount: 6.16, ordinaryTime: false, taxable: true },
      ],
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

  write("ato-payg-2026-07-01.json", `${JSON.stringify(buildPaygSchedule(), null, 2)}\n`);
  for (const pack of AWARD_PACKS) {
    write(pack.file, `${JSON.stringify(withChecksum(pack.payload), null, 2)}\n`);
  }
  writeFileSync(path.join(OUT_DIR, "checksums.json"), `${JSON.stringify(checksums, null, 2)}\n`);
  console.log(checksums);
}

main();
