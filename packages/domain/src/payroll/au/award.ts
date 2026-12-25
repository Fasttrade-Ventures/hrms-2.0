import { money, roundCents } from "../../money";

export type AwardEarningCode =
  | "ordinary"
  | "casual_loading"
  | "overtime"
  | "evening_penalty"
  | "night_penalty"
  | "saturday_penalty"
  | "sunday_penalty"
  | "public_holiday_penalty"
  | "annual_leave"
  | "paid_leave"
  | "leave_loading"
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

/**
 * A multiplier replaces the base rate for the hours it covers. An amount per hour is paid on
 * top of ordinary pay for each hour or part of an hour in the window, Monday to Friday.
 * Casual employees get the multiplier plus the casual loading.
 */
export type AwardPenalty = {
  code:
    | "evening_penalty"
    | "night_penalty"
    | "saturday_penalty"
    | "sunday_penalty"
    | "public_holiday_penalty";
  multiplier?: number;
  amountPerHour?: number;
  fromMinutes?: number;
  toMinutes?: number;
};

/** Overtime rates for hours past the weekly ordinary hours on these days, instead of the tiers. */
export type AwardDayOvertime = { saturday?: number; sunday?: number; publicHoliday?: number };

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
  /** Casual overtime is the full-time overtime rate plus the casual loading. */
  casualOvertimeIncludesLoading?: boolean;
  /** Extra share of the base rate paid on annual leave hours, e.g. 0.175. */
  annualLeaveLoading?: number;
  /** Daily overtime tiers: each applies from `afterHours` of overtime that day. */
  overtime: Array<{ afterHours: number; multiplier: number }>;
  overtimeOnDay?: AwardDayOvertime;
  penalties: AwardPenalty[];
  allowances: Array<{
    code: string;
    name: string;
    amount: number;
    ordinaryTime: boolean;
    taxable: boolean;
  }>;
  minimumEngagementHours: number | null;
  /** Clerks cl 24.4(d): public holiday work is paid for at least this many hours. */
  publicHolidayMinimumHours?: number | null;
};

export type AwardWorkSlice = {
  date: string;
  startMinutes: number;
  endMinutes: number;
  isPublicHoliday: boolean;
  /** Same key means one engagement, including a shift that crosses midnight. */
  engagementKey?: string;
};

export type InterpretAwardInput = {
  pack: AwardPack;
  classificationCode: string;
  employmentBasis: "full_time" | "part_time" | "casual";
  slices: AwardWorkSlice[];
  /** Leave is paid on its own ordinary line; unworked public holidays join ordinary hours. */
  paidLeaveHours: Array<{ hours: number; kind?: "leave" | "annual_leave" | "public_holiday" }>;
  allowanceCodes: string[];
};

const PENALTY_CODES = new Set<AwardPenalty["code"]>([
  "evening_penalty",
  "night_penalty",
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
    if ((row.multiplier === undefined) === (row.amountPerHour === undefined)) invalidRate();
    const penalty: AwardPenalty = { code: code as AwardPenalty["code"] };
    if (row.multiplier !== undefined) penalty.multiplier = positiveNumber(row.multiplier);
    if (row.amountPerHour !== undefined) penalty.amountPerHour = positiveNumber(row.amountPerHour);
    if (penalty.amountPerHour !== undefined && row.fromMinutes === undefined) invalidRate();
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

  let overtimeOnDay: AwardDayOvertime | undefined;
  if (raw.overtimeOnDay !== undefined) {
    const days = raw.overtimeOnDay;
    if (!isRecord(days)) invalidRate();
    overtimeOnDay = {};
    for (const day of ["saturday", "sunday", "publicHoliday"] as const) {
      if (days[day] !== undefined) overtimeOnDay[day] = positiveNumber(days[day]);
    }
  }

  if (
    raw.casualOvertimeIncludesLoading !== undefined &&
    typeof raw.casualOvertimeIncludesLoading !== "boolean"
  ) {
    invalidRate();
  }
  let annualLeaveLoading: number | undefined;
  if (raw.annualLeaveLoading !== undefined) {
    annualLeaveLoading = nonNegativeNumber(raw.annualLeaveLoading);
    if (annualLeaveLoading >= 1) invalidRate();
  }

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
    ...(raw.casualOvertimeIncludesLoading === true ? { casualOvertimeIncludesLoading: true } : {}),
    ...(annualLeaveLoading !== undefined ? { annualLeaveLoading } : {}),
    overtime,
    ...(overtimeOnDay ? { overtimeOnDay } : {}),
    penalties,
    allowances,
    minimumEngagementHours: minimum === null ? null : minimum,
    ...(raw.publicHolidayMinimumHours === undefined || raw.publicHolidayMinimumHours === null
      ? {}
      : { publicHolidayMinimumHours: nonNegativeNumber(raw.publicHolidayMinimumHours) }),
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
  night_penalty: "Night penalty",
  saturday_penalty: "Saturday penalty",
  sunday_penalty: "Sunday penalty",
  public_holiday_penalty: "Public holiday penalty",
  annual_leave: "Annual leave",
  paid_leave: "Paid leave",
  leave_loading: "Annual leave loading",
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

function overlapMinutes(slice: AwardWorkSlice, penalty: AwardPenalty): number {
  if (penalty.fromMinutes === undefined || penalty.toMinutes === undefined) return 0;
  return Math.max(
    0,
    Math.min(slice.endMinutes, penalty.toMinutes) -
      Math.max(slice.startMinutes, penalty.fromMinutes),
  );
}

const TIMED_PENALTY_CODES = new Set<AwardPenalty["code"]>(["evening_penalty", "night_penalty"]);

/**
 * Casual and part-time minimum engagement is per engagement, not per midnight slice.
 * Full-time staff are not given the casual minimum. A public holiday minimum, when the
 * pack sets one, applies to any employee who works that holiday.
 */
function applyAwardMinimums(
  slices: AwardWorkSlice[],
  pack: AwardPack,
  basis: InterpretAwardInput["employmentBasis"],
): AwardWorkSlice[] {
  const next = slices.map((slice) => ({ ...slice }));
  const groups = new Map<string, number[]>();
  next.forEach((slice, index) => {
    const key = slice.engagementKey ?? `${slice.date}:${slice.startMinutes}:${index}`;
    const list = groups.get(key) ?? [];
    list.push(index);
    groups.set(key, list);
  });

  const topUpLast = (indexes: number[], extraHours: number) => {
    if (extraHours <= 0 || indexes.length === 0) return;
    let remaining = extraHours * 60;
    const last = next[indexes[indexes.length - 1] as number] as AwardWorkSlice;
    const room = Math.max(0, 24 * 60 - last.endMinutes);
    const used = Math.min(room, remaining);
    last.endMinutes += used;
    remaining -= used;
    if (remaining > 0) {
      const { year, month, day } = utcDateParts(last.date);
      const nextDay = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
      next.push({
        date: nextDay,
        startMinutes: 0,
        endMinutes: remaining,
        isPublicHoliday: last.isPublicHoliday,
        engagementKey: last.engagementKey,
      });
    }
  };

  for (const indexes of groups.values()) {
    const hours = indexes.reduce((sum, index) => {
      const slice = next[index] as AwardWorkSlice;
      return sum + (slice.endMinutes - slice.startMinutes) / 60;
    }, 0);
    const holiday = indexes.some((index) => (next[index] as AwardWorkSlice).isPublicHoliday);
    let minimum = 0;
    if (basis !== "full_time" && pack.minimumEngagementHours) {
      minimum = Math.max(minimum, pack.minimumEngagementHours);
    }
    if (holiday && pack.publicHolidayMinimumHours) {
      minimum = Math.max(minimum, pack.publicHolidayMinimumHours);
    }
    if (hours > 0 && hours < minimum) topUpLast(indexes, minimum - hours);
  }
  return next;
}

export function interpretAward(input: InterpretAwardInput): AwardEarningLine[] {
  const classification = input.pack.classifications.find(
    (row) => row.code === input.classificationCode,
  );
  if (!classification) {
    throw new Error(`Unknown classification ${input.classificationCode} on pack ${input.pack.id}.`);
  }
  const base = classification.hourlyRate;
  const casual = input.employmentBasis === "casual";
  const buckets = new Map<AwardEarningCode, number>();
  const add = (code: AwardEarningCode, hours: number) => {
    if (hours <= 0) return;
    buckets.set(code, (buckets.get(code) ?? 0) + hours);
  };
  const flatHours = new Map<AwardPenalty["code"], number>();
  const overtimeByMultiplier = new Map<number, number>();
  const addOvertimeAt = (multiplier: number, hours: number) => {
    if (hours <= 0) return;
    overtimeByMultiplier.set(multiplier, (overtimeByMultiplier.get(multiplier) ?? 0) + hours);
  };

  const ordinaryByWeek = new Map<string, number>();
  const takeOrdinary = (date: string, hours: number): number => {
    const week = weekStart(date);
    const used = ordinaryByWeek.get(week) ?? 0;
    const ordinary = Math.min(Math.max(0, input.pack.ordinaryHoursPerWeek - used), hours);
    ordinaryByWeek.set(week, used + ordinary);
    return ordinary;
  };

  const tiers = [...input.pack.overtime].sort((a, b) => a.afterHours - b.afterHours);
  const overtimeByDate = new Map<string, number>();
  const addOvertime = (date: string, hours: number, dayMultiplier: number | undefined) => {
    if (hours <= 0) return;
    if (dayMultiplier !== undefined || tiers.length === 0) {
      addOvertimeAt(dayMultiplier ?? 1.5, hours);
      return;
    }
    const done = overtimeByDate.get(date) ?? 0;
    overtimeByDate.set(date, done + hours);
    tiers.forEach((tier, index) => {
      const from = index === 0 ? 0 : tier.afterHours;
      const to = tiers[index + 1]?.afterHours ?? Number.POSITIVE_INFINITY;
      addOvertimeAt(
        tier.multiplier,
        Math.max(0, Math.min(to, done + hours) - Math.max(from, done)),
      );
    });
  };

  const timedPenalties = input.pack.penalties.filter(
    (row) => TIMED_PENALTY_CODES.has(row.code) && row.multiplier !== undefined,
  );
  const flatPenalties = input.pack.penalties.filter((row) => row.amountPerHour !== undefined);
  const dayOvertime = input.pack.overtimeOnDay ?? {};
  const slices = applyAwardMinimums(
    [...input.slices].sort(
      (a, b) => a.date.localeCompare(b.date) || a.startMinutes - b.startMinutes,
    ),
    input.pack,
    input.employmentBasis,
  );

  for (const slice of slices) {
    if (slice.endMinutes <= slice.startMinutes) {
      throw new Error(
        `Slice on ${slice.date} crosses midnight. Split it before calling interpretAward.`,
      );
    }
    const worked = (slice.endMinutes - slice.startMinutes) / 60;
    const hours = worked;
    const topUp = 0;
    const weekday = utcWeekday(slice.date);

    if (slice.isPublicHoliday || weekday === 6 || weekday === 0) {
      const code = slice.isPublicHoliday
        ? "public_holiday_penalty"
        : weekday === 6
          ? "saturday_penalty"
          : "sunday_penalty";
      const ordinary = takeOrdinary(slice.date, hours);
      add(code, ordinary);
      addOvertime(
        slice.date,
        hours - ordinary,
        slice.isPublicHoliday
          ? dayOvertime.publicHoliday
          : weekday === 6
            ? dayOvertime.saturday
            : dayOvertime.sunday,
      );
      continue;
    }

    for (const penalty of flatPenalties) {
      const minutes = overlapMinutes(slice, penalty);
      if (minutes > 0) {
        flatHours.set(penalty.code, (flatHours.get(penalty.code) ?? 0) + Math.ceil(minutes / 60));
      }
    }

    let timedHours = 0;
    const timed: Array<{ code: AwardEarningCode; hours: number }> = [];
    for (const penalty of timedPenalties) {
      const penaltyHours = overlapMinutes(slice, penalty) / 60;
      if (penaltyHours > 0) {
        timed.push({ code: penalty.code, hours: penaltyHours });
        timedHours += penaltyHours;
      }
    }
    const plainHours = Math.max(0, worked - timedHours) + topUp;
    const plainOrdinary = takeOrdinary(slice.date, plainHours);
    add("ordinary", plainOrdinary);
    let overtimeHours = plainHours - plainOrdinary;
    for (const row of timed) {
      const ordinary = takeOrdinary(slice.date, row.hours);
      add(row.code, ordinary);
      overtimeHours += row.hours - ordinary;
    }
    addOvertime(slice.date, overtimeHours, undefined);
  }

  let leaveHours = 0;
  let annualLeaveHours = 0;
  for (const leave of input.paidLeaveHours) {
    if (leave.kind === "public_holiday") add("ordinary", leave.hours);
    else if (leave.kind === "annual_leave") annualLeaveHours += leave.hours;
    else leaveHours += leave.hours;
  }

  const penaltyMultiplier = new Map(
    input.pack.penalties
      .filter((row) => row.multiplier !== undefined)
      .map((row) => [row.code, row.multiplier as number]),
  );
  const lines: AwardEarningLine[] = [];
  const push = (
    code: Exclude<AwardEarningCode, "allowance">,
    hours: number,
    rate: number,
    name?: string,
    exactRate = false,
  ) => {
    const roundedHours = round2(hours);
    if (roundedHours === 0) return;
    const roundedRate = exactRate ? money(rate).toDecimalPlaces(4).toNumber() : round2(rate);
    lines.push({
      code,
      name: name ?? LINE_NAMES[code],
      hours: roundedHours,
      rate: roundedRate,
      amount: round2(roundedHours * roundedRate),
      ordinaryTime: code !== "overtime",
      taxable: true,
    });
  };

  push("ordinary", buckets.get("ordinary") ?? 0, base);
  push("annual_leave", annualLeaveHours, base);
  push("paid_leave", leaveHours, base);
  if (input.pack.annualLeaveLoading) {
    push(
      "leave_loading",
      annualLeaveHours,
      money(base).times(input.pack.annualLeaveLoading).toNumber(),
      undefined,
      true,
    );
  }
  const overtimeLoading =
    casual && input.pack.casualOvertimeIncludesLoading ? input.pack.casualLoadingRate : 0;
  const overtimeRates = [...overtimeByMultiplier.keys()].sort((a, b) => a - b);
  for (const multiplier of overtimeRates) {
    push(
      "overtime",
      overtimeByMultiplier.get(multiplier) ?? 0,
      base * (multiplier + overtimeLoading),
      overtimeRates.length > 1
        ? `${LINE_NAMES.overtime} (${Math.round((multiplier + overtimeLoading) * 100)}%)`
        : undefined,
    );
  }
  for (const code of [
    "evening_penalty",
    "night_penalty",
    "saturday_penalty",
    "sunday_penalty",
    "public_holiday_penalty",
  ] as const) {
    const multiplier =
      (penaltyMultiplier.get(code) ?? 1) + (casual ? input.pack.casualLoadingRate : 0);
    push(code, buckets.get(code) ?? 0, base * multiplier);
  }
  for (const penalty of flatPenalties) {
    push(penalty.code, flatHours.get(penalty.code) ?? 0, penalty.amountPerHour as number);
  }

  const ordinaryHours = lines.find((row) => row.code === "ordinary")?.hours ?? 0;
  if (casual && ordinaryHours > 0) {
    push("casual_loading", ordinaryHours, base * input.pack.casualLoadingRate);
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
  /** Minutes after midnight a part-day holiday starts, keyed by date. */
  partHolidayFrom?: ReadonlyMap<string, number>;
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
  const engagementKey = `${input.clockInAt}|${input.clockOutAt}`;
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
    const isPublicHoliday = input.holidayDates.has(date);
    const holidayFrom = isPublicHoliday ? undefined : input.partHolidayFrom?.get(date);
    if (holidayFrom !== undefined && startMinutes < holidayFrom && endMinutes > holidayFrom) {
      slices.push({
        date,
        startMinutes,
        endMinutes: holidayFrom,
        isPublicHoliday: false,
        engagementKey,
      });
      slices.push({
        date,
        startMinutes: holidayFrom,
        endMinutes,
        isPublicHoliday: true,
        engagementKey,
      });
    } else if (endMinutes > startMinutes) {
      slices.push({
        date,
        startMinutes,
        endMinutes,
        isPublicHoliday:
          isPublicHoliday || (holidayFrom !== undefined && startMinutes >= holidayFrom),
        engagementKey,
      });
    }
    cursor = sliceEnd;
  }
  return slices;
}
