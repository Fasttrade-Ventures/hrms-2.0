import { describe, expect, it } from "vitest";

import { countWorkingDays } from "./working-days";

describe("countWorkingDays holiday matching", () => {
  it("matches a holiday on its own local calendar date (Merdeka Day, Monday 31 Aug 2026)", () => {
    const day = new Date(2026, 7, 31);
    expect(countWorkingDays(day, day, { weekendMode: "sat_sun", holidays: ["2026-08-31"] })).toBe(0);
    const week = { start: new Date(2026, 7, 31), end: new Date(2026, 8, 4) };
    expect(countWorkingDays(week.start, week.end, { weekendMode: "sat_sun", holidays: ["2026-08-31"] })).toBe(4);
  });

  it("does not treat the day before a holiday as the holiday", () => {
    const friday = new Date(2026, 7, 28);
    expect(countWorkingDays(friday, friday, { weekendMode: "sat_sun", holidays: ["2026-08-31"] })).toBe(1);
  });
});
