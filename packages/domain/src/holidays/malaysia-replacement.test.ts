import { describe, expect, it } from "vitest";

import {
  eaPublicHolidayIssues,
  expandMalaysiaReplacementHolidayDates,
  expandMalaysiaReplacementHolidays,
  nextWorkingDay,
} from "./malaysia-replacement";

describe("expandMalaysiaReplacementHolidays", () => {
  it("adds Monday when a KL/Selangor (sat_sun) holiday falls on Sunday", () => {
    // 2026-11-08 Deepavali is Sunday → Monday 2026-11-09
    const result = expandMalaysiaReplacementHolidays(
      [{ holidayDate: "2026-11-08", name: "Deepavali" }],
      "sat_sun",
    );
    expect(result.map((row) => row.holidayDate)).toEqual(["2026-11-08", "2026-11-09"]);
    expect(result[1]?.name).toContain("Replacement");
  });

  it("does not add Monday for a Saturday-only holiday under sat_sun", () => {
    // 2025-08-31 National Day was Saturday in some years — no Monday replacement
    const result = expandMalaysiaReplacementHolidays(
      [{ holidayDate: "2025-08-30", name: "Saturday holiday" }], // force Saturday
      "sat_sun",
    );
    // 2025-08-30 is Saturday
    expect(result.map((row) => row.holidayDate)).toEqual(["2025-08-30"]);
  });

  it("skips replacement when Monday is already a holiday", () => {
    const result = expandMalaysiaReplacementHolidays(
      [
        { holidayDate: "2026-05-31", name: "Vesak Day" }, // Sunday
        { holidayDate: "2026-06-01", name: "Yang di-Pertuan Agong's Birthday" },
      ],
      "sat_sun",
    );
    expect(result.filter((row) => row.holidayDate === "2026-06-01")).toHaveLength(1);
    expect(result.some((row) => row.name.includes("Replacement"))).toBe(false);
  });

  it("for fri_sat, Saturday PH gets Sunday replacement", () => {
    // 2026-03-21 is Saturday
    const result = expandMalaysiaReplacementHolidays(
      [{ holidayDate: "2026-03-21", name: "Eid al-Fitr" }],
      "fri_sat",
    );
    expect(result.map((row) => row.holidayDate)).toEqual(["2026-03-21", "2026-03-22"]);
  });
});

describe("nextWorkingDay", () => {
  it("moves from Sunday to Monday under sat_sun", () => {
    expect(nextWorkingDay("2026-11-08", "sat_sun")).toBe("2026-11-09");
  });
});

describe("expandMalaysiaReplacementHolidayDates", () => {
  it("expands date-only lists", () => {
    expect(expandMalaysiaReplacementHolidayDates(["2025-08-31"], "sat_sun")).toEqual([
      "2025-08-31",
      "2025-09-01",
    ]);
  });
});

describe("Employment Act public holiday check", () => {
  const kl2026 = [
    ["2026-01-01", "New Year's Day"],
    ["2026-02-01", "Federal Territory Day · Thaipusam"],
    ["2026-02-17", "Chinese New Year"],
    ["2026-02-18", "Chinese New Year (2nd Day)"],
    ["2026-03-21", "Eid al-Fitr"],
    ["2026-03-22", "Eid al-Fitr (2nd Day)"],
    ["2026-05-01", "Labour Day"],
    ["2026-05-27", "Eid al-Adha"],
    ["2026-06-01", "Official Birthday of the Yang di-Pertuan Agong"],
    ["2026-08-31", "National Day"],
    ["2026-09-16", "Malaysia Day"],
    ["2026-11-08", "Deepavali"],
  ].map(([holidayDate, name]) => ({ holidayDate: holidayDate!, name: name! }));

  it("accepts a Kuala Lumpur calendar with all compulsory holidays", () => {
    expect(eaPublicHolidayIssues(kl2026, 2026)).toEqual([]);
  });

  it("reports missing compulsory holidays and a short calendar", () => {
    const issues = eaPublicHolidayIssues(kl2026.filter((h) => !/Labour|Malaysia Day/.test(h.name)), 2026);
    expect(issues).toEqual([
      "Only 10 public holidays in 2026; the Employment Act requires at least 11.",
      "Labour Day is missing from the 2026 calendar (compulsory holiday).",
      "Malaysia Day is missing from the 2026 calendar (compulsory holiday).",
    ]);
    expect(eaPublicHolidayIssues(kl2026.slice(0, 5), 2026)[0]).toMatch(/Only 5 public holidays/);
  });
});
