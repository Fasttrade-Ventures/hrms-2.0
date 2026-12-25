import type { PayFrequency } from "../ytd";

export type PaygBand = { upTo: number; withholding: number };

export type PaygFrequencyTable = {
  withTaxFreeThreshold: PaygBand[];
  noTaxFreeThreshold: PaygBand[];
};

export type PaygSchedule = {
  sourceUrl: string;
  effectiveFrom: string;
  effectiveTo: string;
  checksum: string;
  weekly: PaygFrequencyTable;
  biweekly: PaygFrequencyTable;
  monthly: PaygFrequencyTable;
  studyLoanWeeklyExtra: PaygBand[];
  studyLoanBiweeklyExtra: PaygBand[];
  studyLoanMonthlyExtra: PaygBand[];
  /** Schedule 8 starts the study-loan component lower when the threshold is not claimed. */
  studyLoanNoTaxFreeThreshold?: Record<PayFrequency, PaygBand[]>;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, message: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new Error(message);
  return value;
}

function bands(value: unknown): PaygBand[] {
  if (!Array.isArray(value)) throw new Error("PAYG schedule is missing bands.");
  return value.map((row) => {
    if (!isRecord(row) || typeof row.upTo !== "number" || typeof row.withholding !== "number") {
      throw new Error("PAYG schedule is missing bands.");
    }
    return { upTo: row.upTo, withholding: row.withholding };
  });
}

function frequencyTable(value: unknown): PaygFrequencyTable {
  if (!isRecord(value)) throw new Error("PAYG schedule is missing bands.");
  return {
    withTaxFreeThreshold: bands(value.withTaxFreeThreshold),
    noTaxFreeThreshold: bands(value.noTaxFreeThreshold),
  };
}

export function loadPaygSchedule(raw: unknown): PaygSchedule {
  if (!isRecord(raw)) throw new Error("PAYG schedule is missing sourceUrl.");
  const sourceUrl = requiredText(raw.sourceUrl, "PAYG schedule is missing sourceUrl.");
  const checksum = requiredText(raw.checksum, "PAYG schedule is missing checksum.");
  const effectiveFrom = requiredText(raw.effectiveFrom, "PAYG schedule is missing effectiveFrom.");
  const effectiveTo = requiredText(raw.effectiveTo, "PAYG schedule is missing effectiveTo.");
  if (!ISO_DATE.test(effectiveFrom)) throw new Error("PAYG schedule is missing effectiveFrom.");
  if (!ISO_DATE.test(effectiveTo)) throw new Error("PAYG schedule is missing effectiveTo.");

  const schedule: PaygSchedule = {
    sourceUrl,
    effectiveFrom,
    effectiveTo,
    checksum,
    weekly: frequencyTable(raw.weekly),
    biweekly: frequencyTable(raw.biweekly),
    monthly: frequencyTable(raw.monthly),
    studyLoanWeeklyExtra: bands(raw.studyLoanWeeklyExtra),
    studyLoanBiweeklyExtra: bands(raw.studyLoanBiweeklyExtra),
    studyLoanMonthlyExtra: bands(raw.studyLoanMonthlyExtra),
  };
  const noThreshold = raw.studyLoanNoTaxFreeThreshold;
  if (noThreshold !== undefined) {
    if (!isRecord(noThreshold)) throw new Error("PAYG schedule is missing bands.");
    schedule.studyLoanNoTaxFreeThreshold = {
      weekly: bands(noThreshold.weekly),
      biweekly: bands(noThreshold.biweekly),
      monthly: bands(noThreshold.monthly),
    };
  }
  return schedule;
}

export function requirePaygSchedule(schedules: PaygSchedule[], payDate: string): PaygSchedule {
  const matches = schedules
    .filter((schedule) => schedule.effectiveFrom <= payDate && payDate <= schedule.effectiveTo)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const schedule = matches[0];
  if (!schedule) throw new Error(`Australian PAYG schedule is not loaded for ${payDate}.`);
  return schedule;
}

function withholdingFor(rows: PaygBand[], earnings: number): number {
  const band = rows.find((row) => earnings <= row.upTo);
  if (!band) throw new Error(`PAYG schedule has no band for ${earnings}.`);
  return band.withholding;
}

export function lookupPaygWithholding(input: {
  taxableEarnings: number;
  frequency: PayFrequency;
  taxFreeThreshold: boolean;
  studyLoan: boolean;
  schedule: PaygSchedule;
}): number {
  const table = input.schedule[input.frequency];
  const rows = input.taxFreeThreshold ? table.withTaxFreeThreshold : table.noTaxFreeThreshold;
  const withholding = withholdingFor(rows, input.taxableEarnings);
  if (!input.studyLoan) return withholding;
  const noThreshold = input.taxFreeThreshold ? undefined : input.schedule.studyLoanNoTaxFreeThreshold;
  const extra = noThreshold
    ? noThreshold[input.frequency]
    : input.frequency === "weekly"
      ? input.schedule.studyLoanWeeklyExtra
      : input.frequency === "biweekly"
        ? input.schedule.studyLoanBiweeklyExtra
        : input.schedule.studyLoanMonthlyExtra;
  return withholding + withholdingFor(extra, input.taxableEarnings);
}
