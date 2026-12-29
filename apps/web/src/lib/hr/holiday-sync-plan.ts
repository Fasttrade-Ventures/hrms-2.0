export type OfficialHoliday = { holidayDate: string; name: string };

export type StoredHoliday = {
  id: string;
  holidayDate: string;
  name: string;
  /** State calendar the row was synced from. Null when HR added or edited it. */
  syncKey: string | null;
};

/** Identifies the calendar a branch follows. It changes when the state or weekend changes. */
export function holidaySyncKey(input: {
  country: "MY" | "AU";
  state: string;
  weekendMode?: string;
}): string {
  return input.country === "AU"
    ? `AU:${input.state}`
    : `MY:${input.state.trim()}:${input.weekendMode ?? "sat_sun"}`;
}

/**
 * Compares one branch and year against the official calendar.
 *
 * - Rows HR added or edited (no sync key) are left alone. One that matches the official
 *   date and name exactly is taken over, which also covers imports made before sync keys.
 * - Dates HR removed are not added back.
 * - Rows synced from another calendar are removed when this one does not have the date.
 *   Rows from this calendar are kept, so a short upstream response deletes nothing.
 */
export function planHolidaySync(input: {
  existing: readonly StoredHoliday[];
  official: readonly OfficialHoliday[];
  excludedDates: ReadonlySet<string>;
  syncKey: string;
}): {
  toInsert: OfficialHoliday[];
  toRename: { id: string; name: string }[];
  toTag: string[];
  toDelete: string[];
  skipped: number;
} {
  const existingByDate = new Map(input.existing.map((row) => [row.holidayDate, row]));
  const officialDates = new Set(input.official.map((row) => row.holidayDate));
  const toInsert: OfficialHoliday[] = [];
  const toRename: { id: string; name: string }[] = [];
  const toTag: string[] = [];
  let skipped = 0;

  for (const holiday of input.official) {
    const current = existingByDate.get(holiday.holidayDate);
    if (!current) {
      if (input.excludedDates.has(holiday.holidayDate)) skipped += 1;
      else toInsert.push(holiday);
      continue;
    }
    if (current.name !== holiday.name && current.syncKey !== null) {
      toRename.push({ id: current.id, name: holiday.name });
      continue;
    }
    skipped += 1;
    if (current.name === holiday.name && current.syncKey !== input.syncKey) {
      toTag.push(current.id);
    }
  }

  const toDelete = input.existing
    .filter(
      (row) =>
        row.syncKey !== null &&
        row.syncKey !== input.syncKey &&
        !officialDates.has(row.holidayDate),
    )
    .map((row) => row.id);

  return { toInsert, toRename, toTag, toDelete, skipped };
}
