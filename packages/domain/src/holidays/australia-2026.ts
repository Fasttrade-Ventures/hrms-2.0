/**
 * Australian public holidays for 2026 and 2027, stored as data. Nothing is fetched at runtime.
 *
 * Sources (checked against each other):
 * - Fair Work Ombudsman, public holidays by state and territory:
 *   https://www.fairwork.gov.au/employment-conditions/public-holidays/2026-public-holidays
 *   https://www.fairwork.gov.au/employment-conditions/public-holidays/2027-public-holidays
 * - Fair Work Ombudsman, Easter public holidays:
 *   https://www.fairwork.gov.au/newsroom/news/easter-public-holidays
 * - Queensland: https://www.qld.gov.au/recreation/travel/holidays/public
 * - Western Australia: https://www.wa.gov.au/service/employment/workplace-arrangements/public-holidays-western-australia
 * - Tasmania: https://worksafe.tas.gov.au/topics/laws-and-compliance/public-holidays
 * - Victoria: https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2026
 *
 * Only state-wide days are listed. These include Adelaide Cup Day (SA), Western Australia
 * Day (WA), Reconciliation Day (ACT), Picnic Day (NT), the Friday before the AFL Grand Final
 * (VIC, 2026 only) and Melbourne Cup Day (VIC). Regional and local days (Royal Hobart Regatta, Royal
 * Queensland Show, Recreation Day) are not loaded here.
 */

export const AUSTRALIAN_STATES = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"] as const;
export type AustralianState = (typeof AUSTRALIAN_STATES)[number];

export const SUPPORTED_AU_HOLIDAY_YEARS = [2026, 2027] as const;
export type SupportedAustralianHolidayYear = (typeof SUPPORTED_AU_HOLIDAY_YEARS)[number];

export function isSupportedAustralianHolidayYear(
  year: number,
): year is SupportedAustralianHolidayYear {
  return (SUPPORTED_AU_HOLIDAY_YEARS as readonly number[]).includes(year);
}

export type AustralianHoliday = { holidayDate: string; name: string };

export type HolidayRowKey = {
  branchId: string | null;
  holidayDate: string;
  name: string;
};

/** Message the holiday screen shows when the branch has no Australian state. */
export const SET_BRANCH_STATE_FIRST = "Set the branch state first.";

/** National public holidays. Every state and territory observes these dates. */
const NATIONAL_2026: readonly AustralianHoliday[] = [
  { holidayDate: "2026-01-01", name: "New Year's Day" },
  { holidayDate: "2026-01-26", name: "Australia Day" },
  { holidayDate: "2026-04-03", name: "Good Friday" },
  { holidayDate: "2026-04-06", name: "Easter Monday" },
  { holidayDate: "2026-04-25", name: "Anzac Day" },
  { holidayDate: "2026-12-25", name: "Christmas Day" },
];

/** Boxing Day falls on Saturday 26 December 2026. Tasmania moves it to Monday 28 December. */
const BOXING_DAY_2026: readonly AustralianHoliday[] = [
  { holidayDate: "2026-12-26", name: "Boxing Day" },
  { holidayDate: "2026-12-28", name: "Boxing Day holiday" },
];
const BOXING_DAY_TAS_2026: readonly AustralianHoliday[] = [
  { holidayDate: "2026-12-28", name: "Boxing Day" },
];

/**
 * Anzac Day falls on Saturday 25 April 2026. Only these jurisdictions add Monday
 * 27 April (Fair Work Ombudsman, ACT, NSW and WA lists). VIC, QLD, SA, TAS and NT do not.
 */
const ANZAC_DAY_HOLIDAY_2026: AustralianHoliday = {
  holidayDate: "2026-04-27",
  name: "Anzac Day holiday",
};
const ANZAC_DAY_HOLIDAY_STATES: readonly AustralianState[] = ["NSW", "WA", "ACT"];

/** Easter Saturday (2026-04-04). WA and TAS do not observe it. */
const EASTER_SATURDAY_2026: AustralianHoliday = { holidayDate: "2026-04-04", name: "Easter Saturday" };
const EASTER_SATURDAY_STATES: readonly AustralianState[] = ["NSW", "VIC", "QLD", "SA", "NT", "ACT"];

/** Easter Sunday (2026-04-05). TAS does not observe it. */
const EASTER_SUNDAY_2026: AustralianHoliday = { holidayDate: "2026-04-05", name: "Easter Sunday" };
const EASTER_SUNDAY_STATES: readonly AustralianState[] = ["NSW", "VIC", "QLD", "SA", "WA", "NT", "ACT"];

const STATE_DAYS_2026: Record<AustralianState, readonly AustralianHoliday[]> = {
  NSW: [
    { holidayDate: "2026-06-08", name: "King's Birthday" },
    { holidayDate: "2026-10-05", name: "Labour Day" },
  ],
  VIC: [
    { holidayDate: "2026-03-09", name: "Labour Day" },
    { holidayDate: "2026-06-08", name: "King's Birthday" },
    { holidayDate: "2026-09-25", name: "Friday before the AFL Grand Final" },
    { holidayDate: "2026-11-03", name: "Melbourne Cup Day" },
  ],
  QLD: [
    { holidayDate: "2026-05-04", name: "Labour Day" },
    { holidayDate: "2026-10-05", name: "King's Birthday" },
  ],
  SA: [
    { holidayDate: "2026-06-08", name: "King's Birthday" },
    { holidayDate: "2026-10-05", name: "Labour Day" },
    { holidayDate: "2026-03-09", name: "Adelaide Cup Day" },
  ],
  WA: [
    { holidayDate: "2026-03-02", name: "Labour Day" },
    { holidayDate: "2026-09-28", name: "King's Birthday" },
    { holidayDate: "2026-06-01", name: "Western Australia Day" },
  ],
  TAS: [
    { holidayDate: "2026-03-09", name: "Eight Hours Day" },
    { holidayDate: "2026-06-08", name: "King's Birthday" },
  ],
  NT: [
    { holidayDate: "2026-05-04", name: "May Day" },
    { holidayDate: "2026-06-08", name: "King's Birthday" },
    { holidayDate: "2026-08-03", name: "Picnic Day" },
  ],
  ACT: [
    { holidayDate: "2026-03-09", name: "Canberra Day" },
    { holidayDate: "2026-06-08", name: "King's Birthday" },
    { holidayDate: "2026-10-05", name: "Labour Day" },
    { holidayDate: "2026-06-01", name: "Reconciliation Day" },
  ],
};

const STATE_NAMES: Record<string, AustralianState> = {
  "NEW SOUTH WALES": "NSW",
  VICTORIA: "VIC",
  QUEENSLAND: "QLD",
  "SOUTH AUSTRALIA": "SA",
  "WESTERN AUSTRALIA": "WA",
  TASMANIA: "TAS",
  "NORTHERN TERRITORY": "NT",
  "AUSTRALIAN CAPITAL TERRITORY": "ACT",
};

/** Maps a branch state value (code or full name) to an Australian state code, or null. */
export function normalizeAustralianState(value: string | null | undefined): AustralianState | null {
  const cleaned = (value ?? "").trim().toUpperCase();
  if (!cleaned) return null;
  if ((AUSTRALIAN_STATES as readonly string[]).includes(cleaned)) return cleaned as AustralianState;
  return STATE_NAMES[cleaned] ?? null;
}

/** National plus state or territory public holidays for 2026, sorted by date. */
export function australianHolidays2026(state: AustralianState): AustralianHoliday[] {
  const rows: AustralianHoliday[] = [
    ...NATIONAL_2026,
    ...(state === "TAS" ? BOXING_DAY_TAS_2026 : BOXING_DAY_2026),
    ...STATE_DAYS_2026[state],
  ];
  if (ANZAC_DAY_HOLIDAY_STATES.includes(state)) rows.push(ANZAC_DAY_HOLIDAY_2026);
  if (EASTER_SATURDAY_STATES.includes(state)) rows.push(EASTER_SATURDAY_2026);
  if (EASTER_SUNDAY_STATES.includes(state)) rows.push(EASTER_SUNDAY_2026);
  return rows
    .map((row) => ({ ...row }))
    .sort((a, b) => a.holidayDate.localeCompare(b.holidayDate));
}

/**
 * 2027 national public holidays.
 * Christmas Day falls on Saturday 25 Dec (Monday 27 Dec is an additional public holiday).
 * Easter Sunday (28 Mar) is observed nationwide starting in 2027 (Tasmania added it from 2027).
 */
const NATIONAL_2027: readonly AustralianHoliday[] = [
  { holidayDate: "2027-01-01", name: "New Year's Day" },
  { holidayDate: "2027-01-26", name: "Australia Day" },
  { holidayDate: "2027-03-26", name: "Good Friday" },
  { holidayDate: "2027-03-28", name: "Easter Sunday" },
  { holidayDate: "2027-03-29", name: "Easter Monday" },
  { holidayDate: "2027-12-25", name: "Christmas Day" },
  { holidayDate: "2027-12-27", name: "Christmas Day holiday" },
];

/** Boxing Day falls on Sunday 26 Dec 2027. Tasmania moves it to Tuesday 28 Dec. */
const BOXING_DAY_2027: readonly AustralianHoliday[] = [
  { holidayDate: "2027-12-26", name: "Boxing Day" },
  { holidayDate: "2027-12-28", name: "Boxing Day holiday" },
];
const BOXING_DAY_TAS_2027: readonly AustralianHoliday[] = [
  { holidayDate: "2027-12-28", name: "Boxing Day" },
];

/** Easter Saturday (2027-03-27). WA and TAS do not observe it. */
const EASTER_SATURDAY_2027: AustralianHoliday = {
  holidayDate: "2027-03-27",
  name: "Easter Saturday",
};

/**
 * Anzac Day falls on Sunday 25 April 2027:
 * - NSW, WA, ACT observe Sunday 25 April plus an additional Monday 26 April holiday.
 * - QLD, NT substitute Monday 26 April.
 * - VIC, SA, TAS observe Sunday 25 April only.
 */
const ANZAC_ACTUAL_2027_STATES: readonly AustralianState[] = ["NSW", "VIC", "SA", "WA", "TAS", "ACT"];
const ANZAC_ADDITIONAL_2027_STATES: readonly AustralianState[] = ["NSW", "WA", "ACT"];
const ANZAC_SUBSTITUTE_2027_STATES: readonly AustralianState[] = ["QLD", "NT"];

/** VIC: add the Friday before the AFL Grand Final once the Victorian Government publishes it. */
const STATE_DAYS_2027: Record<AustralianState, readonly AustralianHoliday[]> = {
  NSW: [
    { holidayDate: "2027-06-14", name: "King's Birthday" },
    { holidayDate: "2027-10-04", name: "Labour Day" },
  ],
  VIC: [
    { holidayDate: "2027-03-08", name: "Labour Day" },
    { holidayDate: "2027-06-14", name: "King's Birthday" },
    { holidayDate: "2027-11-02", name: "Melbourne Cup Day" },
  ],
  QLD: [
    { holidayDate: "2027-05-03", name: "Labour Day" },
    { holidayDate: "2027-10-04", name: "King's Birthday" },
  ],
  SA: [
    { holidayDate: "2027-03-08", name: "Adelaide Cup Day" },
    { holidayDate: "2027-06-14", name: "King's Birthday" },
    { holidayDate: "2027-10-04", name: "Labour Day" },
  ],
  WA: [
    { holidayDate: "2027-03-01", name: "Labour Day" },
    { holidayDate: "2027-06-07", name: "Western Australia Day" },
    { holidayDate: "2027-09-27", name: "King's Birthday" },
  ],
  TAS: [
    { holidayDate: "2027-03-08", name: "Eight Hours Day" },
    { holidayDate: "2027-06-14", name: "King's Birthday" },
  ],
  NT: [
    { holidayDate: "2027-05-03", name: "May Day" },
    { holidayDate: "2027-06-14", name: "King's Birthday" },
    { holidayDate: "2027-08-02", name: "Picnic Day" },
  ],
  ACT: [
    { holidayDate: "2027-03-08", name: "Canberra Day" },
    { holidayDate: "2027-05-31", name: "Reconciliation Day" },
    { holidayDate: "2027-06-14", name: "King's Birthday" },
    { holidayDate: "2027-10-04", name: "Labour Day" },
  ],
};

function australianHolidays2027(state: AustralianState): AustralianHoliday[] {
  const rows: AustralianHoliday[] = [
    ...NATIONAL_2027,
    ...(state === "TAS" ? BOXING_DAY_TAS_2027 : BOXING_DAY_2027),
    ...STATE_DAYS_2027[state],
  ];
  if (EASTER_SATURDAY_STATES.includes(state)) rows.push(EASTER_SATURDAY_2027);
  if (ANZAC_ACTUAL_2027_STATES.includes(state)) {
    rows.push({ holidayDate: "2027-04-25", name: "Anzac Day" });
  }
  if (ANZAC_ADDITIONAL_2027_STATES.includes(state)) {
    rows.push({ holidayDate: "2027-04-26", name: "Anzac Day holiday" });
  }
  if (ANZAC_SUBSTITUTE_2027_STATES.includes(state)) {
    rows.push({ holidayDate: "2027-04-26", name: "Anzac Day" });
  }
  return rows
    .map((row) => ({ ...row }))
    .sort((a, b) => a.holidayDate.localeCompare(b.holidayDate));
}

/** National plus state or territory public holidays for a supported year (2026–2027), sorted by date. */
export function australianHolidays(state: AustralianState, year: number): AustralianHoliday[] {
  if (year === 2026) return australianHolidays2026(state);
  if (year === 2027) return australianHolidays2027(state);
  throw new Error(`Australian public holidays are not bundled for ${year}.`);
}

/** A public holiday that starts part-way through the day and runs to midnight. */
export type AustralianPartDayHoliday = AustralianHoliday & { fromMinutes: number };

/** Fair Work Ombudsman 2026 list: QLD from 6 pm, SA and NT from 7 pm. */
const PART_DAY_2026: Partial<Record<AustralianState, readonly AustralianPartDayHoliday[]>> = {
  QLD: [{ holidayDate: "2026-12-24", name: "Christmas Eve (from 6 pm)", fromMinutes: 18 * 60 }],
  SA: [
    { holidayDate: "2026-12-24", name: "Christmas Eve (from 7 pm)", fromMinutes: 19 * 60 },
    { holidayDate: "2026-12-31", name: "New Year's Eve (from 7 pm)", fromMinutes: 19 * 60 },
  ],
  NT: [
    { holidayDate: "2026-12-24", name: "Christmas Eve (from 7 pm)", fromMinutes: 19 * 60 },
    { holidayDate: "2026-12-31", name: "New Year's Eve (from 7 pm)", fromMinutes: 19 * 60 },
  ],
};

/**
 * Part-day public holidays for 2026. They are not stored as holiday rows because the rest
 * of the app treats a holiday row as a whole day off; only award pay applies them.
 */
export function australianPartDayHolidays2026(state: AustralianState): AustralianPartDayHoliday[] {
  return (PART_DAY_2026[state] ?? []).map((row) => ({ ...row }));
}

/**
 * The same evenings in another year. State holiday Acts fix them to 24 and 31 December every
 * year rather than gazetting them, so only the year changes.
 */
export function australianPartDayHolidays(
  state: AustralianState,
  year: number,
): AustralianPartDayHoliday[] {
  return australianPartDayHolidays2026(state).map((row) => ({
    ...row,
    holidayDate: `${year}${row.holidayDate.slice(4)}`,
  }));
}

/**
 * Returns the incoming rows that are not already stored, so loading twice adds nothing.
 * A row is a duplicate when the branch, date and name match. The `holidays` table also has
 * a unique index on branch and date, so a date the branch already has under another name
 * is skipped too. Duplicates inside `incoming` are collapsed.
 */
export function holidayRowsToInsert<T extends HolidayRowKey>(
  existing: readonly HolidayRowKey[],
  incoming: readonly T[],
): T[] {
  const taken = new Set<string>();
  for (const row of existing) {
    taken.add(`${row.branchId ?? ""}|${row.holidayDate}`);
  }

  const result: T[] = [];
  for (const row of incoming) {
    const key = `${row.branchId ?? ""}|${row.holidayDate}`;
    if (taken.has(key)) continue;
    taken.add(key);
    result.push(row);
  }
  return result;
}
