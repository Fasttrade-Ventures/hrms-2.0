import { money, roundCents } from "../../money";

export type AwardEarningCode =
  | "ordinary"
  | "casual_loading"
  | "overtime"
  | "evening_penalty"
  | "saturday_penalty"
  | "sunday_penalty"
  | "public_holiday_penalty"
  | "allowance";

export type AwardEarningLine = {
  code: AwardEarningCode;
  name: string;
  hours: number | null;
  rate: number | null;
  amount: number;
  ordinaryTime: boolean;
  taxable: boolean;
};

export type AwardPenalty = {
  code: "evening_penalty" | "saturday_penalty" | "sunday_penalty" | "public_holiday_penalty";
  multiplier: number;
  fromMinutes?: number;
  toMinutes?: number;
};

export type AwardPack = {
  id: string;
  name: string;
  sourceUrl: string;
  effectiveFrom: string;
  checksum: string;
  ordinaryHoursPerWeek: number;
  classifications: Array<{ code: string; name: string; hourlyRate: number }>;
  casualLoadingRate: number;
  casualLoadingAppliesTo: "ordinary_only";
  overtime: Array<{ afterHours: number; multiplier: number }>;
  penalties: AwardPenalty[];
  allowances: Array<{
    code: string;
    name: string;
    amount: number;
    ordinaryTime: boolean;
    taxable: boolean;
  }>;
  minimumEngagementHours: number | null;
};

export type AwardWorkSlice = {
  date: string;
  startMinutes: number;
  endMinutes: number;
  isPublicHoliday: boolean;
};

export type InterpretAwardInput = {
  pack: AwardPack;
  classificationCode: string;
  employmentBasis: "full_time" | "part_time" | "casual";
  slices: AwardWorkSlice[];
  paidLeaveHours: Array<{ hours: number }>;
  allowanceCodes: string[];
};

const PENALTY_CODES = new Set<AwardPenalty["code"]>([
  "evening_penalty",
  "saturday_penalty",
  "sunday_penalty",
  "public_holiday_penalty",
]);

function missingSourceUrl(): never {
  throw new Error("Award pack is missing sourceUrl.");
}

function invalidRate(): never {
  throw new Error("Award pack has an invalid classification rate.");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") invalidRate();
  return value;
}

function positiveNumber(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) invalidRate();
  return value;
}

function nonNegativeNumber(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) invalidRate();
  return value;
}

export function loadAwardPack(raw: unknown): AwardPack {
  if (!isRecord(raw)) missingSourceUrl();
  const sourceUrl = raw.sourceUrl;
  if (typeof sourceUrl !== "string" || !sourceUrl.startsWith("https://")) missingSourceUrl();

  const effectiveFrom = raw.effectiveFrom;
  if (typeof effectiveFrom !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom))
    invalidRate();
  const checksum = raw.checksum;
  if (typeof checksum !== "string" || checksum.length === 0) invalidRate();
  if (raw.casualLoadingAppliesTo !== "ordinary_only") invalidRate();

  if (!Array.isArray(raw.classifications) || raw.classifications.length === 0) invalidRate();
  const classifications = raw.classifications.map((row) => {
    if (!isRecord(row)) invalidRate();
    return {
      code: requiredText(row.code),
      name: requiredText(row.name),
      hourlyRate: positiveNumber(row.hourlyRate),
    };
  });

  if (!Array.isArray(raw.overtime)) invalidRate();
  const overtime = raw.overtime.map((row) => {
    if (!isRecord(row)) invalidRate();
    return {
      afterHours: nonNegativeNumber(row.afterHours),
      multiplier: positiveNumber(row.multiplier),
    };
  });

  if (!Array.isArray(raw.penalties)) invalidRate();
  const penalties = raw.penalties.map((row) => {
    if (!isRecord(row)) invalidRate();
    const code = row.code;
    if (typeof code !== "string" || !PENALTY_CODES.has(code as AwardPenalty["code"])) invalidRate();
    const penalty: AwardPenalty = {
      code: code as AwardPenalty["code"],
      multiplier: positiveNumber(row.multiplier),
    };
    if (row.fromMinutes !== undefined) penalty.fromMinutes = nonNegativeNumber(row.fromMinutes);
    if (row.toMinutes !== undefined) penalty.toMinutes = nonNegativeNumber(row.toMinutes);
    return penalty;
  });

  if (!Array.isArray(raw.allowances)) invalidRate();
  const allowances = raw.allowances.map((row) => {
    if (!isRecord(row)) invalidRate();
    if (typeof row.ordinaryTime !== "boolean" || typeof row.taxable !== "boolean") invalidRate();
    return {
      code: requiredText(row.code),
      name: requiredText(row.name),
      amount: nonNegativeNumber(row.amount),
      ordinaryTime: row.ordinaryTime,
      taxable: row.taxable,
    };
  });

  const minimum = raw.minimumEngagementHours;
  if (
    minimum !== null &&
    (typeof minimum !== "number" || !Number.isFinite(minimum) || minimum < 0)
  ) {
    invalidRate();
  }

  return {
    id: requiredText(raw.id),
    name: requiredText(raw.name),
    sourceUrl,
    effectiveFrom,
    checksum,
    ordinaryHoursPerWeek: positiveNumber(raw.ordinaryHoursPerWeek),
    classifications,
    casualLoadingRate: nonNegativeNumber(raw.casualLoadingRate),
    casualLoadingAppliesTo: "ordinary_only",
    overtime,
    penalties,
    allowances,
    minimumEngagementHours: minimum === null ? null : minimum,
  };
}

function round2(value: number): number {
  return roundCents(money(value)).toNumber();
}

const LINE_NAMES: Record<Exclude<AwardEarningCode, "allowance">, string> = {
  ordinary: "Ordinary",
  casual_loading: "Casual loading",
  overtime: "Overtime",
  evening_penalty: "Evening penalty",
  saturday_penalty: "Saturday penalty",
  sunday_penalty: "Sunday penalty",
  public_holiday_penalty: "Public holiday penalty",
};

function utcDateParts(isoDate: string): { year: number; month: number; day: number } {
  const [yearText, monthText, dayText] = isoDate.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (
    !yearText ||
    !monthText ||
    !dayText ||
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    throw new Error(`Slice date ${isoDate} is not a calendar date.`);
  }
  return { year, month, day };
}

function weekStart(isoDate: string): string {
  const { year, month, day } = utcDateParts(isoDate);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const weekday = utc.getUTCDay();
  const delta = weekday === 0 ? -6 : 1 - weekday;
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
}

function utcWeekday(isoDate: string): number {
  const { year, month, day } = utcDateParts(isoDate);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function interpretAward(input: InterpretAwardInput): AwardEarningLine[] {
  const classification = input.pack.classifications.find(
    (row) => row.code === input.classificationCode,
  );
  if (!classification) {
    throw new Error(`Unknown classification ${input.classificationCode} on pack ${input.pack.id}.`);
  }
  const base = classification.hourlyRate;
  const buckets = new Map<AwardEarningCode, number>();
  const add = (code: AwardEarningCode, hours: number) => {
    if (hours <= 0) return;
    buckets.set(code, (buckets.get(code) ?? 0) + hours);
  };
  const ordinaryByWeek = new Map<string, number>();
  const slices = [...input.slices].sort(
    (a, b) => a.date.localeCompare(b.date) || a.startMinutes - b.startMinutes,
  );

  for (const slice of slices) {
    if (slice.endMinutes <= slice.startMinutes) {
      throw new Error(
        `Slice on ${slice.date} crosses midnight. Split it before calling interpretAward.`,
      );
    }
    const worked = (slice.endMinutes - slice.startMinutes) / 60;
    const minimum = input.pack.minimumEngagementHours;
    const hours = minimum !== null && worked < minimum ? minimum : worked;
    const topUp = hours - worked;
    const weekday = utcWeekday(slice.date);

    if (slice.isPublicHoliday) {
      add("public_holiday_penalty", hours);
      continue;
    }
    if (weekday === 6) {
      add("saturday_penalty", hours);
      continue;
    }
    if (weekday === 0) {
      add("sunday_penalty", hours);
      continue;
    }

    const evening = input.pack.penalties.find((row) => row.code === "evening_penalty");
    let eveningHours = 0;
    if (evening?.fromMinutes !== undefined && evening.toMinutes !== undefined) {
      const overlap =
        Math.min(slice.endMinutes, evening.toMinutes) -
        Math.max(slice.startMinutes, evening.fromMinutes);
      if (overlap > 0) eveningHours = overlap / 60;
    }
    const dayOrdinary = Math.max(0, worked - eveningHours) + topUp;
    const used = ordinaryByWeek.get(weekStart(slice.date)) ?? 0;
    const room = Math.max(0, input.pack.ordinaryHoursPerWeek - used);
    const ordinaryHours = Math.min(room, dayOrdinary);
    ordinaryByWeek.set(weekStart(slice.date), used + ordinaryHours);
    add("ordinary", ordinaryHours);
    add("overtime", dayOrdinary - ordinaryHours);
    add("evening_penalty", eveningHours);
  }

  for (const leave of input.paidLeaveHours) add("ordinary", leave.hours);

  const overtimeMultiplier = input.pack.overtime[0]?.multiplier ?? 1.5;
  const penaltyMultiplier = new Map(input.pack.penalties.map((row) => [row.code, row.multiplier]));
  const lines: AwardEarningLine[] = [];
  for (const code of [
    "ordinary",
    "overtime",
    "evening_penalty",
    "saturday_penalty",
    "sunday_penalty",
    "public_holiday_penalty",
  ] as const) {
    const hrs = round2(buckets.get(code) ?? 0);
    if (hrs === 0) continue;
    const multiplier =
      code === "ordinary"
        ? 1
        : code === "overtime"
          ? overtimeMultiplier
          : (penaltyMultiplier.get(code) ?? 1);
    const rate = round2(base * multiplier);
    lines.push({
      code,
      name: LINE_NAMES[code],
      hours: hrs,
      rate,
      amount: round2(hrs * rate),
      ordinaryTime: code === "ordinary",
      taxable: true,
    });
  }

  const ordinaryHours = lines.find((row) => row.code === "ordinary")?.hours ?? 0;
  if (input.employmentBasis === "casual" && ordinaryHours > 0) {
    const rate = round2(base * input.pack.casualLoadingRate);
    lines.push({
      code: "casual_loading",
      name: LINE_NAMES.casual_loading,
      hours: ordinaryHours,
      rate,
      amount: round2(ordinaryHours * rate),
      ordinaryTime: true,
      taxable: true,
    });
  }

  for (const code of input.allowanceCodes) {
    const allowance = input.pack.allowances.find((row) => row.code === code);
    if (!allowance) throw new Error(`Unknown allowance ${code} on pack ${input.pack.id}.`);
    lines.push({
      code: "allowance",
      name: allowance.name,
      hours: null,
      rate: null,
      amount: round2(allowance.amount),
      ordinaryTime: allowance.ordinaryTime,
      taxable: allowance.taxable,
    });
  }
  return lines;
}

/** The wall-clock time in a zone, as a UTC timestamp with the same date and time fields. */
function wallClockMs(ms: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ms));
  const field = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(
    field("year"),
    field("month") - 1,
    field("day"),
    field("hour"),
    field("minute"),
    field("second"),
    ms % 1000,
  );
}

/**
 * Splits a clock interval on midnight so interpretAward never sees a crossing slice.
 * With a time zone, dates and minutes are the local wall clock; without one they are UTC.
 */
export function clockIntervalToAwardSlices(input: {
  clockInAt: string;
  clockOutAt: string;
  holidayDates: ReadonlySet<string>;
  timeZone?: string;
}): AwardWorkSlice[] {
  const rawStart = new Date(input.clockInAt).getTime();
  const rawEnd = new Date(input.clockOutAt).getTime();
  const local = (ms: number) =>
    input.timeZone && Number.isFinite(ms) ? wallClockMs(ms, input.timeZone) : ms;
  const start = new Date(local(rawStart));
  const end = new Date(local(rawEnd));
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end.getTime() <= start.getTime()
  ) {
    return [];
  }

  const slices: AwardWorkSlice[] = [];
  let cursor = start.getTime();
  const endMs = end.getTime();
  while (cursor < endMs) {
    const cursorDate = new Date(cursor);
    const nextMidnight = Date.UTC(
      cursorDate.getUTCFullYear(),
      cursorDate.getUTCMonth(),
      cursorDate.getUTCDate() + 1,
    );
    const sliceEnd = Math.min(endMs, nextMidnight);
    const date = cursorDate.toISOString().slice(0, 10);
    const dayStart = Date.UTC(
      cursorDate.getUTCFullYear(),
      cursorDate.getUTCMonth(),
      cursorDate.getUTCDate(),
    );
    const startMinutes = (cursor - dayStart) / 60_000;
    const endMinutes =
      sliceEnd === nextMidnight ? 24 * 60 : startMinutes + (sliceEnd - cursor) / 60_000;
    if (endMinutes > startMinutes) {
      slices.push({
        date,
        startMinutes,
        endMinutes,
        isPublicHoliday: input.holidayDates.has(date),
      });
    }
    cursor = sliceEnd;
  }
  return slices;
}
