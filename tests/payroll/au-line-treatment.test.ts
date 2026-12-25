import { money, type PayrunLine } from "@hrms/domain";
import { describe, expect, it } from "vitest";

import {
  awardPaidLeaveHours,
  markRecomputedAuLines,
  markStoredRateLines,
  replaceBasicWithAward,
  usualWorkHours,
} from "../../apps/web/src/lib/payroll/au/award-pay";

const flags = { isEpf: false, isSocso: false, isEis: false, isPcb: false, isHrdf: false };
const line = (code: string, amount: number): PayrunLine => ({ code, amount: money(amount), flags });

describe("Australian pay line treatment", () => {
  it("keeps reimbursed claims out of PAYG and overtime and claims out of super", () => {
    const marked = markStoredRateLines([
      line("BASIC", 7083.33),
      line("OT_PAY", 129.06),
      line("CLAIM_REIMB", 103),
      line("CLAIM_TAXABLE", 40),
    ]);
    expect(marked.map((row) => [row.code, row.ordinaryTime, row.taxable])).toEqual([
      ["BASIC", true, true],
      ["OT_PAY", false, true],
      ["CLAIM_REIMB", false, false],
      ["CLAIM_TAXABLE", false, true],
    ]);
  });

  it("counts penalties for ordinary hours as ordinary time when recomputing stored lines", () => {
    const marked = markRecomputedAuLines([
      line("ordinary", 500),
      line("saturday_penalty", 150),
      line("annual_leave", 228),
      line("leave_loading", 39.9),
      line("overtime", 90),
      line("CLAIM_REIMB", 20),
    ]);
    expect(marked.map((row) => [row.code, row.ordinaryTime, row.taxable])).toEqual([
      ["ordinary", true, true],
      ["saturday_penalty", true, true],
      ["annual_leave", true, true],
      ["leave_loading", true, true],
      ["overtime", false, true],
      ["CLAIM_REIMB", false, false],
    ]);
  });

  it("keeps reimbursed claims out of PAYG for award employees", () => {
    const lines = replaceBasicWithAward(
      [
        line("BASIC", 1000),
        line("OT_PAY", 90),
        line("DED_UNPAID_LEAVE", -40),
        line("CLAIM_REIMB", 50),
      ],
      [{ ...line("ordinary", 1200), ordinaryTime: true, taxable: true }],
    );
    expect(lines.map((row) => [row.code, row.taxable])).toEqual([
      ["ordinary", true],
      ["CLAIM_REIMB", false],
    ]);
  });

  it("pays award staff for approved leave and, if full-time, unworked weekday public holidays", () => {
    const base = {
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      standardDayHours: 7.6,
      holidayDates: new Set(["2026-12-25", "2026-12-26", "2026-12-28"]),
      workedDates: new Set(["2026-12-28"]),
      leave: [
        { startDate: "2026-11-30", endDate: "2026-12-02", halfDay: false },
        { startDate: "2026-12-24", endDate: "2026-12-24", halfDay: true },
      ],
    };
    const hours = (employmentBasis: "full_time" | "part_time" | "casual") =>
      awardPaidLeaveHours({ ...base, employmentBasis }).reduce((sum, row) => sum + row.hours, 0);
    expect(hours("full_time")).toBeCloseTo(7.6 * 2 + 3.8 + 7.6);
    expect(hours("part_time")).toBeCloseTo(7.6 * 2 + 3.8);
    expect(hours("casual")).toBe(0);
  });

  it("tags annual leave so the award can add the leave loading", () => {
    const rows = awardPaidLeaveHours({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      employmentBasis: "full_time",
      standardDayHours: 7.6,
      holidayDates: new Set(),
      workedDates: new Set(),
      leave: [
        { startDate: "2026-12-14", endDate: "2026-12-15", halfDay: false, annual: true },
        { startDate: "2026-12-16", endDate: "2026-12-16", halfDay: false },
      ],
    });
    expect(rows).toEqual([
      { hours: 7.6, kind: "annual_leave" },
      { hours: 7.6, kind: "annual_leave" },
      { hours: 7.6, kind: "leave" },
    ]);
  });

  it("pays part-time staff for a public holiday they are rostered on or usually work", () => {
    const holidays = usualWorkHours({
      dates: ["2026-12-25", "2026-12-28", "2026-12-26"],
      rosteredHoursByDate: new Map([["2026-12-28", 5]]),
      workedHoursByDate: new Map([
        ["2026-12-18", 6],
        ["2026-12-11", 6],
        ["2026-12-04", 6],
        ["2026-12-19", 4],
      ]),
    });
    expect([...holidays]).toEqual([
      ["2026-12-25", 6],
      ["2026-12-28", 5],
    ]);
    const rows = awardPaidLeaveHours({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      employmentBasis: "part_time",
      standardDayHours: 7.6,
      holidayDates: new Set(["2026-12-25", "2026-12-28"]),
      workedDates: new Set(),
      leave: [],
      usualHours: holidays,
    });
    expect(rows).toEqual([
      { hours: 6, kind: "public_holiday" },
      { hours: 5, kind: "public_holiday" },
    ]);
    const leave = awardPaidLeaveHours({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      employmentBasis: "part_time",
      standardDayHours: 7.6,
      holidayDates: new Set(),
      workedDates: new Set(),
      leave: [{ startDate: "2026-12-25", endDate: "2026-12-25", halfDay: true }],
      usualHours: holidays,
    });
    expect(leave).toEqual([{ hours: 3, kind: "leave" }]);
  });

  it("pays a full-time employee who works weekends for holidays on their usual days only", () => {
    const usualHours = usualWorkHours({
      dates: ["2026-12-25", "2026-12-26", "2026-12-28"],
      rosteredHoursByDate: new Map(),
      workedHoursByDate: new Map(
        ["04", "05", "11", "12", "18", "19"].map((day) => [`2026-12-${day}`, 8]),
      ),
    });
    const rows = awardPaidLeaveHours({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      employmentBasis: "full_time",
      standardDayHours: 7.6,
      holidayDates: new Set(["2026-12-25", "2026-12-26", "2026-12-28"]),
      workedDates: new Set(),
      leave: [],
      usualHours,
    });
    expect(rows).toEqual([
      { hours: 7.6, kind: "public_holiday" },
      { hours: 7.6, kind: "public_holiday" },
    ]);
    const weekdayOnly = awardPaidLeaveHours({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      employmentBasis: "full_time",
      standardDayHours: 7.6,
      holidayDates: new Set(["2026-12-25", "2026-12-26", "2026-12-28"]),
      workedDates: new Set(),
      leave: [],
      usualHours: new Map([["2026-12-25", 8]]),
    });
    expect(weekdayOnly).toHaveLength(2);
  });

  it("does not pay a part-time holiday on a day they only worked twice in four weeks", () => {
    const holidays = usualWorkHours({
      dates: ["2026-12-25"],
      rosteredHoursByDate: new Map(),
      workedHoursByDate: new Map([
        ["2026-12-18", 6],
        ["2026-12-04", 6],
      ]),
    });
    expect(holidays.size).toBe(0);
  });
});
