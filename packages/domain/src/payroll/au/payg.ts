import type { PayFrequency } from "../ytd";

export type PaygBand = { upTo: number; withholding: number };

export type PaygFrequencyTable = {
  withTaxFreeThreshold: PaygBand[];
  noTaxFreeThreshold: PaygBand[];
};

/** One row of an ATO coefficient table: y = a·x − b for weekly earnings below `lessThan`. */
export type PaygCoefficient = { lessThan: number | null; a: number; b: number };

/** Schedule 1 scales that use coefficients. Scale 4 (no TFN) is a flat rate. */
export type PaygFormulaScale =
  | "no_tax_free_threshold"
  | "tax_free_threshold"
  | "foreign_resident"
  | "full_medicare_exemption"
  | "half_medicare_exemption";

export const PAYG_SCALES = [
  "standard",
  "foreign_resident",
  "full_medicare_exemption",
  "half_medicare_exemption",
  "no_tfn_resident",
  "no_tfn_foreign_resident",
  "working_holiday_maker",
  "working_holiday_maker_no_tfn",
] as const;

/** `standard` means scale 1 or 2, picked by the tax-free threshold claim. */
export type PaygScale = (typeof PAYG_SCALES)[number];

export function paygScaleOrStandard(value: unknown): PaygScale {
  return PAYG_SCALES.find((scale) => scale === value) ?? "standard";
}

export type PaygFormulas = {
  scales: Record<PaygFormulaScale, PaygCoefficient[]>;
  studyLoan: {
    /** Schedule 8 table for payees who claimed the threshold, foreign residents, and scales 5 and 6. */
    taxFreeThreshold: PaygCoefficient[];
    noTaxFreeThreshold: PaygCoefficient[];
  };
  noTfnRate: { resident: number; foreignResident: number };
  /** Schedule 15. The rate is picked by payments made earlier in the income year. */
  workingHolidayMaker?: WorkingHolidayMakerRates;
};

export type WorkingHolidayMakerRates = {
  sourceUrl: string;
  /** Applies while earlier payments this income year are below `priorPaymentsBelow`. */
  rates: Array<{ priorPaymentsBelow: number | null; rate: number }>;
  noTfnRate: number;
};

export type PaygSchedule = {
  sourceUrl: string;
  effectiveFrom: string;
  effectiveTo: string;
  checksum: string;
  /** ATO coefficients. When present they are used instead of the bands. */
  formulas?: PaygFormulas;
  weekly?: PaygFrequencyTable;
  biweekly?: PaygFrequencyTable;
  monthly?: PaygFrequencyTable;
  studyLoanWeeklyExtra?: PaygBand[];
  studyLoanBiweeklyExtra?: PaygBand[];
  studyLoanMonthlyExtra?: PaygBand[];
  /** Schedule 8 starts the study-loan component lower when the threshold is not claimed. */
  studyLoanNoTaxFreeThreshold?: Record<PayFrequency, PaygBand[]>;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const FORMULA_SCALES: PaygFormulaScale[] = [
  "no_tax_free_threshold",
  "tax_free_threshold",
  "foreign_resident",
  "full_medicare_exemption",
  "half_medicare_exemption",
];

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

function coefficients(value: unknown): PaygCoefficient[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("PAYG schedule has invalid coefficients.");
  }
  const rows = value.map((row) => {
    if (
      !isRecord(row) ||
      typeof row.a !== "number" ||
      typeof row.b !== "number" ||
      !(row.lessThan === null || typeof row.lessThan === "number")
    ) {
      throw new Error("PAYG schedule has invalid coefficients.");
    }
    return { lessThan: row.lessThan, a: row.a, b: row.b };
  });
  if (rows[rows.length - 1]?.lessThan !== null) {
    throw new Error("PAYG schedule has invalid coefficients.");
  }
  return rows;
}

function rate(value: unknown): number {
  if (typeof value !== "number" || !(value > 0 && value < 1)) {
    throw new Error("PAYG schedule has invalid coefficients.");
  }
  return value;
}

function workingHolidayMaker(value: unknown): WorkingHolidayMakerRates {
  if (!isRecord(value) || !Array.isArray(value.rates) || value.rates.length === 0) {
    throw new Error("PAYG schedule has invalid working holiday maker rates.");
  }
  const sourceUrl = requiredText(
    value.sourceUrl,
    "PAYG schedule has invalid working holiday maker rates.",
  );
  const rates = value.rates.map((row) => {
    if (
      !isRecord(row) ||
      !(row.priorPaymentsBelow === null || typeof row.priorPaymentsBelow === "number")
    ) {
      throw new Error("PAYG schedule has invalid working holiday maker rates.");
    }
    return { priorPaymentsBelow: row.priorPaymentsBelow, rate: rate(row.rate) };
  });
  if (rates[rates.length - 1]?.priorPaymentsBelow !== null) {
    throw new Error("PAYG schedule has invalid working holiday maker rates.");
  }
  return { sourceUrl, rates, noTfnRate: rate(value.noTfnRate) };
}

function formulas(value: unknown): PaygFormulas {
  if (!isRecord(value) || !isRecord(value.scales) || !isRecord(value.studyLoan)) {
    throw new Error("PAYG schedule has invalid coefficients.");
  }
  const rawScales = value.scales;
  const scales = Object.fromEntries(
    FORMULA_SCALES.map((scale) => [scale, coefficients(rawScales[scale])]),
  ) as Record<PaygFormulaScale, PaygCoefficient[]>;
  const noTfn = value.noTfnRate;
  if (!isRecord(noTfn)) throw new Error("PAYG schedule has invalid coefficients.");
  return {
    scales,
    studyLoan: {
      taxFreeThreshold: coefficients(value.studyLoan.taxFreeThreshold),
      noTaxFreeThreshold: coefficients(value.studyLoan.noTaxFreeThreshold),
    },
    noTfnRate: { resident: rate(noTfn.resident), foreignResident: rate(noTfn.foreignResident) },
    ...(value.workingHolidayMaker === undefined
      ? {}
      : { workingHolidayMaker: workingHolidayMaker(value.workingHolidayMaker) }),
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

  if (raw.formulas !== undefined) {
    return { sourceUrl, effectiveFrom, effectiveTo, checksum, formulas: formulas(raw.formulas) };
  }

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

function withholdingFor(rows: PaygBand[] | undefined, earnings: number): number {
  const band = rows?.find((row) => earnings <= row.upTo);
  if (!band) throw new Error(`PAYG schedule has no band for ${earnings}.`);
  return band.withholding;
}

/** Weekly amount in whole dollars: x = whole dollars + 99c, y = a·x − b, rounded half up. */
export function weeklyFormulaAmount(rows: PaygCoefficient[], wholeDollars: number): number {
  const row = rows.find((c) => c.lessThan === null || wholeDollars < c.lessThan);
  if (!row) throw new Error(`No PAYG coefficient for ${wholeDollars}.`);
  const a = Math.round(row.a * 10_000);
  const b = Math.round(row.b * 10_000);
  const scaled = a * (wholeDollars * 100 + 99) - b * 100;
  if (scaled <= 0) return 0;
  return Math.floor((scaled + 500_000) / 1_000_000);
}

/** Schedule 1 conversion: fortnightly halves then doubles; monthly uses ×3÷13 and ×13÷3. */
export function formulaWithholding(
  rows: PaygCoefficient[],
  earnings: number,
  frequency: PayFrequency,
): number {
  const earningsCents = Math.round(earnings * 100);
  if (frequency === "weekly") {
    return weeklyFormulaAmount(rows, Math.floor(earningsCents / 100));
  }
  if (frequency === "biweekly") {
    return weeklyFormulaAmount(rows, Math.floor(earningsCents / 200)) * 2;
  }
  const adjusted = earningsCents % 100 === 33 ? earningsCents + 1 : earningsCents;
  const weekly = weeklyFormulaAmount(rows, Math.floor((adjusted * 3) / 1300));
  return Math.floor((weekly * 13 * 2 + 3) / 6);
}

function formulaScale(scale: PaygScale, taxFreeThreshold: boolean): PaygFormulaScale {
  if (scale === "standard")
    return taxFreeThreshold ? "tax_free_threshold" : "no_tax_free_threshold";
  if (
    scale === "no_tfn_resident" ||
    scale === "no_tfn_foreign_resident" ||
    scale === "working_holiday_maker" ||
    scale === "working_holiday_maker_no_tfn"
  ) {
    throw new Error("This scale is a flat rate.");
  }
  return scale;
}

/**
 * Schedule 15: y = a·x on whole-dollar earnings, rounded to the nearest dollar. Cents are
 * dropped instead at the top rate and when no TFN was given.
 */
export function workingHolidayMakerWithholding(input: {
  taxableEarnings: number;
  priorPaymentsThisIncomeYear: number;
  tfnProvided: boolean;
  rates: WorkingHolidayMakerRates;
}): number {
  const earnings = Math.floor(Math.max(0, input.taxableEarnings));
  const top = input.rates.rates[input.rates.rates.length - 1]?.rate ?? input.rates.noTfnRate;
  const rate = input.tfnProvided
    ? (input.rates.rates.find(
        (row) =>
          row.priorPaymentsBelow === null ||
          input.priorPaymentsThisIncomeYear < row.priorPaymentsBelow,
      )?.rate ?? top)
    : input.rates.noTfnRate;
  const cents = Math.round(earnings * rate * 100);
  if (!input.tfnProvided || rate >= top) return Math.floor(cents / 100);
  return Math.floor((cents + 50) / 100);
}

export function lookupPaygWithholding(input: {
  taxableEarnings: number;
  frequency: PayFrequency;
  taxFreeThreshold: boolean;
  studyLoan: boolean;
  schedule: PaygSchedule;
  scale?: PaygScale;
  /** Gross already paid this income year (1 July to 30 June); Schedule 15 needs it. */
  priorPaymentsThisIncomeYear?: number;
}): number {
  const scale = input.scale ?? "standard";
  const formulas = input.schedule.formulas;
  if (scale === "working_holiday_maker" || scale === "working_holiday_maker_no_tfn") {
    const rates = formulas?.workingHolidayMaker;
    if (!rates) {
      throw new Error(
        "This PAYG schedule has no working holiday maker rates. Load a schedule with Schedule 15.",
      );
    }
    return workingHolidayMakerWithholding({
      taxableEarnings: input.taxableEarnings,
      priorPaymentsThisIncomeYear: input.priorPaymentsThisIncomeYear ?? 0,
      tfnProvided: scale === "working_holiday_maker",
      rates,
    });
  }
  if (formulas) {
    if (scale === "no_tfn_resident" || scale === "no_tfn_foreign_resident") {
      const rate =
        scale === "no_tfn_resident"
          ? formulas.noTfnRate.resident
          : formulas.noTfnRate.foreignResident;
      return Math.floor(Math.floor(Math.max(0, input.taxableEarnings)) * rate);
    }
    const resolved = formulaScale(scale, input.taxFreeThreshold);
    const withholding = formulaWithholding(
      formulas.scales[resolved],
      input.taxableEarnings,
      input.frequency,
    );
    if (!input.studyLoan) return withholding;
    const studyLoanRows =
      resolved === "no_tax_free_threshold"
        ? formulas.studyLoan.noTaxFreeThreshold
        : formulas.studyLoan.taxFreeThreshold;
    return withholding + formulaWithholding(studyLoanRows, input.taxableEarnings, input.frequency);
  }

  if (scale !== "standard") {
    throw new Error(
      "This PAYG schedule only covers scales 1 and 2. Load a schedule with ATO coefficients.",
    );
  }
  const table = input.schedule[input.frequency];
  if (!table) throw new Error("PAYG schedule is missing bands.");
  const rows = input.taxFreeThreshold ? table.withTaxFreeThreshold : table.noTaxFreeThreshold;
  const withholding = withholdingFor(rows, input.taxableEarnings);
  if (!input.studyLoan) return withholding;
  const noThreshold = input.taxFreeThreshold
    ? undefined
    : input.schedule.studyLoanNoTaxFreeThreshold;
  const extra = noThreshold
    ? noThreshold[input.frequency]
    : input.frequency === "weekly"
      ? input.schedule.studyLoanWeeklyExtra
      : input.frequency === "biweekly"
        ? input.schedule.studyLoanBiweeklyExtra
        : input.schedule.studyLoanMonthlyExtra;
  return withholding + withholdingFor(extra, input.taxableEarnings);
}
