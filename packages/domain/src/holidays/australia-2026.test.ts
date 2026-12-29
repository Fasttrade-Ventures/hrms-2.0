import { describe, expect, it } from "vitest";

import {
  AUSTRALIAN_STATES,
  SUPPORTED_AU_HOLIDAY_YEARS,
  australianHolidays,
  australianHolidays2026,
  australianPartDayHolidays,
  australianPartDayHolidays2026,
  holidayRowsToInsert,
  isSupportedAustralianHolidayYear,
  normalizeAustralianState,
} from "./australia-2026";

const NSW_REQUIRED = [
  "2026-01-01",
  "2026-01-26",
  "2026-04-03",
  "2026-04-05",
  "2026-04-06",
  "2026-04-25",
  "2026-04-27",
  "2026-12-25",
  "2026-12-26",
  "2026-12-28",
];

describe("australianHolidays2026", () => {
  it("includes the national days and weekend substitutes for NSW", () => {
    const dates = australianHolidays2026("NSW").map((h) => h.holidayDate);
    for (const date of NSW_REQUIRED) {
      expect(dates).toContain(date);
    }
  });

  it("adds Anzac Day holiday 2026-04-27 only for NSW, WA and ACT (Fair Work)", () => {
    const withSubstitute = ["NSW", "WA", "ACT"] as const;
    const withoutSubstitute = ["VIC", "QLD", "SA", "TAS", "NT"] as const;
    for (const state of withSubstitute) {
      expect(australianHolidays2026(state).map((h) => h.holidayDate)).toContain("2026-04-27");
    }
    for (const state of withoutSubstitute) {
      expect(australianHolidays2026(state).map((h) => h.holidayDate)).not.toContain("2026-04-27");
    }
    for (const state of AUSTRALIAN_STATES) {
      const dates = australianHolidays2026(state).map((h) => h.holidayDate);
      expect(dates).toContain("2026-04-25");
      expect(dates).toContain("2026-12-28");
    }
  });

  it("includes NSW state days", () => {
    const rows = australianHolidays2026("NSW");
    expect(rows.find((h) => h.name === "King's Birthday")?.holidayDate).toBe("2026-06-08");
    expect(rows.find((h) => h.name === "Labour Day")?.holidayDate).toBe("2026-10-05");
    expect(rows.find((h) => h.name === "Easter Saturday")?.holidayDate).toBe("2026-04-04");
  });

  it("uses each state's own Labour Day equivalent and King's Birthday", () => {
    const byState = (state: Parameters<typeof australianHolidays2026>[0], name: string) =>
      australianHolidays2026(state).find((h) => h.name === name)?.holidayDate;
    expect(byState("WA", "King's Birthday")).toBe("2026-09-28");
    expect(byState("QLD", "King's Birthday")).toBe("2026-10-05");
    expect(byState("QLD", "Labour Day")).toBe("2026-05-04");
    expect(byState("WA", "Labour Day")).toBe("2026-03-02");
    expect(byState("VIC", "Labour Day")).toBe("2026-03-09");
    expect(byState("ACT", "Canberra Day")).toBe("2026-03-09");
    expect(byState("TAS", "Eight Hours Day")).toBe("2026-03-09");
    expect(byState("NT", "May Day")).toBe("2026-05-04");
  });

  it("includes the six state-wide days in the right states only", () => {
    const expected = [
      ["SA", "Adelaide Cup Day", "2026-03-09"],
      ["WA", "Western Australia Day", "2026-06-01"],
      ["ACT", "Reconciliation Day", "2026-06-01"],
      ["NT", "Picnic Day", "2026-08-03"],
      ["VIC", "Friday before the AFL Grand Final", "2026-09-25"],
      ["VIC", "Melbourne Cup Day", "2026-11-03"],
    ] as const;
    for (const [state, name, date] of expected) {
      for (const other of AUSTRALIAN_STATES) {
        const row = australianHolidays2026(other).find((h) => h.name === name);
        if (other === state) expect(row?.holidayDate).toBe(date);
        else expect(row).toBeUndefined();
      }
    }
  });

  it("does not add regional days", () => {
    const names = AUSTRALIAN_STATES.flatMap((state) => australianHolidays2026(state).map((h) => h.name));
    for (const regional of ["Royal Hobart Regatta", "Royal Queensland Show", "Recreation Day"]) {
      expect(names).not.toContain(regional);
    }
  });

  it("does not add Easter Saturday where the state does not observe it", () => {
    for (const state of ["WA", "TAS"] as const) {
      expect(australianHolidays2026(state).map((h) => h.holidayDate)).not.toContain("2026-04-04");
    }
  });

  it("adds Easter Sunday everywhere except Tasmania", () => {
    for (const state of AUSTRALIAN_STATES) {
      const dates = australianHolidays2026(state).map((h) => h.holidayDate);
      if (state === "TAS") expect(dates).not.toContain("2026-04-05");
      else expect(dates).toContain("2026-04-05");
    }
  });

  it("moves Boxing Day to Monday 28 December in Tasmania", () => {
    const tas = australianHolidays2026("TAS");
    expect(tas.map((h) => h.holidayDate)).not.toContain("2026-12-26");
    expect(tas.find((h) => h.name === "Boxing Day")?.holidayDate).toBe("2026-12-28");
    expect(australianHolidays2026("NSW").map((h) => h.holidayDate)).toContain("2026-12-26");
  });

  it("has no duplicate date and name inside one state's list", () => {
    for (const state of AUSTRALIAN_STATES) {
      const keys = australianHolidays2026(state).map((h) => `${h.holidayDate}|${h.name}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("has one holiday per date inside a state (matches the branch/date unique index)", () => {
    for (const state of AUSTRALIAN_STATES) {
      const dates = australianHolidays2026(state).map((h) => h.holidayDate);
      expect(new Set(dates).size).toBe(dates.length);
    }
  });

  it("only contains 2026 dates", () => {
    for (const state of AUSTRALIAN_STATES) {
      for (const h of australianHolidays2026(state)) {
        expect(h.holidayDate.startsWith("2026-")).toBe(true);
      }
    }
  });
});

describe("normalizeAustralianState", () => {
  it("accepts codes and full names, ignoring case and spacing", () => {
    expect(normalizeAustralianState(" nsw ")).toBe("NSW");
    expect(normalizeAustralianState("New South Wales")).toBe("NSW");
    expect(normalizeAustralianState("Australian Capital Territory")).toBe("ACT");
  });

  it("returns null for blank, null or non-Australian values", () => {
    expect(normalizeAustralianState("")).toBeNull();
    expect(normalizeAustralianState(null)).toBeNull();
    expect(normalizeAustralianState("Selangor")).toBeNull();
  });
});

describe("holidayRowsToInsert", () => {
  const branchId = "branch-1";
  const incoming = australianHolidays2026("NSW").map((h) => ({ ...h, branchId }));

  it("inserts everything when nothing exists", () => {
    expect(holidayRowsToInsert([], incoming)).toHaveLength(incoming.length);
  });

  it("adds no duplicate branch, date and name on a second load", () => {
    const first = holidayRowsToInsert([], incoming);
    const second = holidayRowsToInsert(first, incoming);
    expect(second).toEqual([]);
  });

  it("only inserts the missing rows", () => {
    const existing = incoming.slice(0, 3);
    expect(holidayRowsToInsert(existing, incoming)).toHaveLength(incoming.length - 3);
  });

  it("treats another branch as separate", () => {
    const other = incoming.map((row) => ({ ...row, branchId: "branch-2" }));
    expect(holidayRowsToInsert(incoming, other)).toHaveLength(other.length);
  });

  it("skips a date that a branch already has under another name (unique index)", () => {
    const existing = [{ branchId, holidayDate: "2026-01-01", name: "Company New Year" }];
    const result = holidayRowsToInsert(existing, incoming);
    expect(result.map((r) => r.holidayDate)).not.toContain("2026-01-01");
  });

  it("removes duplicates inside the incoming list", () => {
    const doubled = [...incoming, ...incoming];
    expect(holidayRowsToInsert([], doubled)).toHaveLength(incoming.length);
  });
});

describe("australianPartDayHolidays2026", () => {
  it("lists evening holidays only for QLD, SA and NT", () => {
    expect(australianPartDayHolidays2026("QLD")).toEqual([
      { holidayDate: "2026-12-24", name: "Christmas Eve (from 6 pm)", fromMinutes: 1080 },
    ]);
    expect(australianPartDayHolidays2026("SA").map((row) => row.fromMinutes)).toEqual([1140, 1140]);
    expect(australianPartDayHolidays2026("NT")).toHaveLength(2);
    expect(australianPartDayHolidays2026("NSW")).toEqual([]);
  });

  it("repeats the same evenings in later years", () => {
    expect(australianPartDayHolidays("SA", 2027).map((row) => row.holidayDate)).toEqual([
      "2027-12-24",
      "2027-12-31",
    ]);
    expect(australianPartDayHolidays("NSW", 2027)).toEqual([]);
  });
});

describe("australianHolidays (2027)", () => {
  it("lists 2026 and 2027 as supported years", () => {
    expect(SUPPORTED_AU_HOLIDAY_YEARS).toEqual([2026, 2027]);
    expect(isSupportedAustralianHolidayYear(2026)).toBe(true);
    expect(isSupportedAustralianHolidayYear(2027)).toBe(true);
    expect(isSupportedAustralianHolidayYear(2028)).toBe(false);
    expect(() => australianHolidays("NSW", 2028)).toThrow(/not bundled for 2028/);
  });

  it("includes 2027 national, Easter, and weekend Christmas/Boxing Day substitutes for NSW", () => {
    const dates = australianHolidays("NSW", 2027).map((h) => h.holidayDate);
    for (const date of [
      "2027-01-01",
      "2027-01-26",
      "2027-03-26",
      "2027-03-27",
      "2027-03-28",
      "2027-03-29",
      "2027-04-25",
      "2027-04-26",
      "2027-12-25",
      "2027-12-26",
      "2027-12-27",
      "2027-12-28",
    ]) {
      expect(dates).toContain(date);
    }
  });

  it("handles 2027 Anzac Day Sunday rules per state", () => {
    for (const state of ["NSW", "WA", "ACT"] as const) {
      const dates = australianHolidays(state, 2027).map((h) => h.holidayDate);
      expect(dates).toContain("2027-04-25");
      expect(dates).toContain("2027-04-26");
    }
    for (const state of ["QLD", "NT"] as const) {
      const dates = australianHolidays(state, 2027).map((h) => h.holidayDate);
      expect(dates).not.toContain("2027-04-25");
      expect(dates).toContain("2027-04-26");
    }
    for (const state of ["VIC", "SA", "TAS"] as const) {
      const dates = australianHolidays(state, 2027).map((h) => h.holidayDate);
      expect(dates).toContain("2027-04-25");
      expect(dates).not.toContain("2027-04-26");
    }
  });

  it("includes Easter Sunday for all states including Tasmania in 2027 and moves TAS Boxing Day to 28 Dec", () => {
    for (const state of AUSTRALIAN_STATES) {
      expect(australianHolidays(state, 2027).map((h) => h.holidayDate)).toContain("2027-03-28");
    }
    const tasDates = australianHolidays("TAS", 2027).map((h) => h.holidayDate);
    expect(tasDates).not.toContain("2027-12-26");
    expect(tasDates).toContain("2027-12-28");
    expect(tasDates).toContain("2027-12-27");
  });

  it("leaves out the 2027 AFL Grand Final Friday until Victoria publishes the date", () => {
    const names = australianHolidays("VIC", 2027).map((h) => h.name);
    expect(names).toContain("Melbourne Cup Day");
    expect(names).not.toContain("Friday before the AFL Grand Final");
  });

  it("has one holiday per date and only 2027 dates inside every state", () => {
    for (const state of AUSTRALIAN_STATES) {
      const rows = australianHolidays(state, 2027);
      const dates = rows.map((h) => h.holidayDate);
      expect(new Set(dates).size).toBe(dates.length);
      for (const date of dates) {
        expect(date.startsWith("2027-")).toBe(true);
      }
    }
  });
});
