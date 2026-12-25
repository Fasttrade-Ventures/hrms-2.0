import { describe, expect, it } from "vitest";

import { money, roundCents } from "../../money";
import {
  clockIntervalToAwardSlices,
  interpretAward,
  loadAwardPack,
  type AwardPack,
  type InterpretAwardInput,
} from "./award";

describe("roundCents", () => {
  it("rounds half-up to two decimal places", () => {
    expect(roundCents(money("1.005")).toFixed(2)).toBe("1.01");
    expect(roundCents(money("1.004")).toFixed(2)).toBe("1.00");
  });
});

const fixturePack: AwardPack = {
  id: "fixture-award",
  name: "Fixture Award",
  sourceUrl: "https://example.test/fixture-award",
  effectiveFrom: "2026-07-01",
  checksum: "fixture",
  ordinaryHoursPerWeek: 38,
  classifications: [{ code: "L1", name: "Level 1", hourlyRate: 30 }],
  casualLoadingRate: 0.25,
  casualLoadingAppliesTo: "ordinary_only",
  overtime: [{ afterHours: 0, multiplier: 1.5 }],
  penalties: [
    { code: "evening_penalty", multiplier: 1.15, fromMinutes: 18 * 60, toMinutes: 24 * 60 },
    { code: "saturday_penalty", multiplier: 1.25 },
    { code: "sunday_penalty", multiplier: 1.5 },
    { code: "public_holiday_penalty", multiplier: 2.5 },
  ],
  allowances: [{ code: "meal", name: "Meal", amount: 15, ordinaryTime: false, taxable: true }],
  minimumEngagementHours: 2,
};

function line(input: InterpretAwardInput, code: string) {
  return interpretAward(input).find((row) => row.code === code);
}

describe("interpretAward", () => {
  it("pays a full-time weekday at the classification rate", () => {
    const ordinary = line(
      {
        pack: fixturePack,
        classificationCode: "L1",
        employmentBasis: "full_time",
        slices: [
          { date: "2026-12-07", startMinutes: 9 * 60, endMinutes: 17 * 60, isPublicHoliday: false },
        ],
        paidLeaveHours: [],
        allowanceCodes: [],
      },
      "ordinary",
    );
    expect(ordinary).toMatchObject({
      hours: 8,
      rate: 30,
      amount: 240,
      ordinaryTime: true,
      taxable: true,
    });
  });

  it("adds casual loading on ordinary hours only", () => {
    const lines = interpretAward({
      pack: fixturePack,
      classificationCode: "L1",
      employmentBasis: "casual",
      slices: [
        { date: "2026-12-07", startMinutes: 9 * 60, endMinutes: 17 * 60, isPublicHoliday: false },
      ],
      paidLeaveHours: [],
      allowanceCodes: [],
    });
    expect(lines.find((row) => row.code === "ordinary")?.amount).toBe(240);
    expect(lines.find((row) => row.code === "casual_loading")).toMatchObject({
      hours: 8,
      rate: 7.5,
      amount: 60,
      ordinaryTime: true,
    });
  });

  it("pays Saturday, Sunday, and public holiday penalties", () => {
    const saturday = line(
      {
        pack: fixturePack,
        classificationCode: "L1",
        employmentBasis: "full_time",
        slices: [
          { date: "2026-12-12", startMinutes: 9 * 60, endMinutes: 13 * 60, isPublicHoliday: false },
        ],
        paidLeaveHours: [],
        allowanceCodes: [],
      },
      "saturday_penalty",
    );
    expect(saturday).toMatchObject({ hours: 4, rate: 37.5, amount: 150, ordinaryTime: true });

    const holiday = line(
      {
        pack: fixturePack,
        classificationCode: "L1",
        employmentBasis: "full_time",
        slices: [
          { date: "2026-12-07", startMinutes: 9 * 60, endMinutes: 17 * 60, isPublicHoliday: true },
        ],
        paidLeaveHours: [],
        allowanceCodes: [],
      },
      "public_holiday_penalty",
    );
    expect(holiday).toMatchObject({ hours: 8, rate: 75, amount: 600 });
  });

  it("splits a weekday evening overlap and tops a short casual shift up to the minimum", () => {
    const lines = interpretAward({
      pack: fixturePack,
      classificationCode: "L1",
      employmentBasis: "full_time",
      slices: [
        { date: "2026-12-07", startMinutes: 16 * 60, endMinutes: 20 * 60, isPublicHoliday: false },
      ],
      paidLeaveHours: [],
      allowanceCodes: [],
    });
    expect(lines.find((row) => row.code === "ordinary")).toMatchObject({ hours: 2, amount: 60 });
    expect(lines.find((row) => row.code === "evening_penalty")).toMatchObject({
      hours: 2,
      rate: 34.5,
      amount: 69,
    });

    const short = line(
      {
        pack: fixturePack,
        classificationCode: "L1",
        employmentBasis: "casual",
        slices: [
          { date: "2026-12-07", startMinutes: 9 * 60, endMinutes: 10 * 60, isPublicHoliday: false },
        ],
        paidLeaveHours: [],
        allowanceCodes: [],
      },
      "ordinary",
    );
    expect(short).toMatchObject({ hours: 2, amount: 60 });

    const fullTimeShort = line(
      {
        pack: fixturePack,
        classificationCode: "L1",
        employmentBasis: "full_time",
        slices: [
          { date: "2026-12-07", startMinutes: 9 * 60, endMinutes: 10 * 60, isPublicHoliday: false },
        ],
        paidLeaveHours: [],
        allowanceCodes: [],
      },
      "ordinary",
    );
    expect(fullTimeShort).toMatchObject({ hours: 1, amount: 30 });
  });

  it("moves hours past 38 in the Monday week to overtime", () => {
    const slices = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"].map(
      (date) => ({
        date,
        startMinutes: 9 * 60,
        endMinutes: 17 * 60,
        isPublicHoliday: false,
      }),
    );
    const lines = interpretAward({
      pack: fixturePack,
      classificationCode: "L1",
      employmentBasis: "full_time",
      slices,
      paidLeaveHours: [],
      allowanceCodes: [],
    });
    expect(lines.find((row) => row.code === "ordinary")).toMatchObject({ hours: 38, amount: 1140 });
    expect(lines.find((row) => row.code === "overtime")).toMatchObject({
      hours: 2,
      rate: 45,
      amount: 90,
      ordinaryTime: false,
    });
  });

  it("pays leave as ordinary time and allowances as flat amounts", () => {
    const lines = interpretAward({
      pack: fixturePack,
      classificationCode: "L1",
      employmentBasis: "full_time",
      slices: [],
      paidLeaveHours: [{ hours: 7.6 }],
      allowanceCodes: ["meal"],
    });
    expect(lines.find((row) => row.code === "paid_leave")).toMatchObject({
      name: "Paid leave",
      hours: 7.6,
      amount: 228,
      ordinaryTime: true,
    });
    expect(lines.find((row) => row.code === "allowance")).toMatchObject({
      name: "Meal",
      hours: null,
      rate: null,
      amount: 15,
      ordinaryTime: false,
      taxable: true,
    });
  });

  it("adds the casual loading to weekend and evening penalty rates", () => {
    const lines = interpretAward({
      pack: fixturePack,
      classificationCode: "L1",
      employmentBasis: "casual",
      slices: [
        { date: "2026-12-12", startMinutes: 9 * 60, endMinutes: 13 * 60, isPublicHoliday: false },
        { date: "2026-12-13", startMinutes: 9 * 60, endMinutes: 13 * 60, isPublicHoliday: false },
        { date: "2026-12-08", startMinutes: 17 * 60, endMinutes: 20 * 60, isPublicHoliday: false },
      ],
      paidLeaveHours: [],
      allowanceCodes: [],
    });
    const byCode = (code: string) => lines.find((row) => row.code === code);
    expect(byCode("saturday_penalty")).toMatchObject({ hours: 4, rate: 45, amount: 180 });
    expect(byCode("sunday_penalty")).toMatchObject({ hours: 4, rate: 52.5, amount: 210 });
    expect(byCode("evening_penalty")).toMatchObject({ hours: 2, rate: 42, amount: 84 });
    expect(byCode("casual_loading")).toMatchObject({ hours: 1, rate: 7.5, amount: 7.5 });
  });

  it("splits daily overtime into tiers and pays weekend hours past the week as overtime", () => {
    const pack: AwardPack = {
      ...fixturePack,
      overtime: [
        { afterHours: 0, multiplier: 1.5 },
        { afterHours: 2, multiplier: 2 },
      ],
      overtimeOnDay: { sunday: 2 },
    };
    const weekdays = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"].map((date) => ({
      date,
      startMinutes: 8 * 60,
      endMinutes: 17 * 60 + 30,
      isPublicHoliday: false,
    }));
    const lines = interpretAward({
      pack,
      classificationCode: "L1",
      employmentBasis: "full_time",
      slices: [
        ...weekdays,
        { date: "2026-12-11", startMinutes: 8 * 60, endMinutes: 12 * 60, isPublicHoliday: false },
        { date: "2026-12-13", startMinutes: 9 * 60, endMinutes: 12 * 60, isPublicHoliday: false },
      ],
      paidLeaveHours: [],
      allowanceCodes: [],
    });
    expect(lines.find((row) => row.code === "ordinary")).toMatchObject({ hours: 38 });
    expect(lines.filter((row) => row.code === "overtime")).toEqual([
      expect.objectContaining({ name: "Overtime (150%)", hours: 2, rate: 45 }),
      expect.objectContaining({ name: "Overtime (200%)", hours: 5, rate: 60, ordinaryTime: false }),
    ]);
    expect(lines.find((row) => row.code === "sunday_penalty")).toBeUndefined();
  });

  it("pays a flat amount for each hour or part of an hour in a flat penalty window", () => {
    const pack: AwardPack = {
      ...fixturePack,
      penalties: [
        { code: "evening_penalty", amountPerHour: 2.95, fromMinutes: 19 * 60, toMinutes: 24 * 60 },
        { code: "night_penalty", amountPerHour: 4.42, fromMinutes: 0, toMinutes: 7 * 60 },
      ],
    };
    const lines = interpretAward({
      pack,
      classificationCode: "L1",
      employmentBasis: "full_time",
      slices: [
        {
          date: "2026-12-08",
          startMinutes: 16 * 60,
          endMinutes: 21 * 60 + 30,
          isPublicHoliday: false,
        },
      ],
      paidLeaveHours: [],
      allowanceCodes: [],
    });
    expect(lines.find((row) => row.code === "ordinary")).toMatchObject({ hours: 5.5, amount: 165 });
    expect(lines.find((row) => row.code === "evening_penalty")).toMatchObject({
      hours: 3,
      rate: 2.95,
      amount: 8.85,
      ordinaryTime: true,
    });
    expect(() =>
      loadAwardPack({ ...pack, penalties: [{ code: "evening_penalty", amountPerHour: 2.95 }] }),
    ).toThrow("Award pack has an invalid classification rate.");
  });

  it("rejects an unknown classification, a midnight crossing, a bad pack, and an unknown allowance", () => {
    expect(() =>
      interpretAward({
        pack: fixturePack,
        classificationCode: "NOPE",
        employmentBasis: "full_time",
        slices: [],
        paidLeaveHours: [],
        allowanceCodes: [],
      }),
    ).toThrow("Unknown classification NOPE on pack fixture-award.");

    expect(() =>
      interpretAward({
        pack: fixturePack,
        classificationCode: "L1",
        employmentBasis: "full_time",
        slices: [
          { date: "2026-12-07", startMinutes: 22 * 60, endMinutes: 6 * 60, isPublicHoliday: false },
        ],
        paidLeaveHours: [],
        allowanceCodes: [],
      }),
    ).toThrow("Slice on 2026-12-07 crosses midnight. Split it before calling interpretAward.");

    expect(() => loadAwardPack({ ...fixturePack, sourceUrl: "" })).toThrow(
      "Award pack is missing sourceUrl.",
    );

    expect(() =>
      interpretAward({
        pack: fixturePack,
        classificationCode: "L1",
        employmentBasis: "full_time",
        slices: [],
        paidLeaveHours: [],
        allowanceCodes: ["tools"],
      }),
    ).toThrow("Unknown allowance tools on pack fixture-award.");
  });
});

describe("clockIntervalToAwardSlices", () => {
  it("keeps a same-day shift as one slice", () => {
    expect(
      clockIntervalToAwardSlices({
        clockInAt: "2026-12-07T09:00:00.000Z",
        clockOutAt: "2026-12-07T17:00:00.000Z",
        holidayDates: new Set(),
      }),
    ).toEqual([
      {
        date: "2026-12-07",
        startMinutes: 9 * 60,
        endMinutes: 17 * 60,
        isPublicHoliday: false,
        engagementKey: "2026-12-07T09:00:00.000Z|2026-12-07T17:00:00.000Z",
      },
    ]);
  });

  it("splits a shift that crosses midnight and flags each date", () => {
    expect(
      clockIntervalToAwardSlices({
        clockInAt: "2026-12-07T22:00:00.000Z",
        clockOutAt: "2026-12-08T06:00:00.000Z",
        holidayDates: new Set(["2026-12-08"]),
      }),
    ).toEqual([
      {
        date: "2026-12-07",
        startMinutes: 22 * 60,
        endMinutes: 24 * 60,
        isPublicHoliday: false,
        engagementKey: "2026-12-07T22:00:00.000Z|2026-12-08T06:00:00.000Z",
      },
      {
        date: "2026-12-08",
        startMinutes: 0,
        endMinutes: 6 * 60,
        isPublicHoliday: true,
        engagementKey: "2026-12-07T22:00:00.000Z|2026-12-08T06:00:00.000Z",
      },
    ]);
  });

  it("uses the company's local wall clock when a time zone is given", () => {
    expect(
      clockIntervalToAwardSlices({
        clockInAt: "2026-12-06T22:00:00.000Z",
        clockOutAt: "2026-12-07T06:00:00.000Z",
        holidayDates: new Set(),
        timeZone: "Australia/Sydney",
      }),
    ).toEqual([
      {
        date: "2026-12-07",
        startMinutes: 9 * 60,
        endMinutes: 17 * 60,
        isPublicHoliday: false,
        engagementKey: "2026-12-06T22:00:00.000Z|2026-12-07T06:00:00.000Z",
      },
    ]);
    expect(
      clockIntervalToAwardSlices({
        clockInAt: "2026-12-11T22:00:00.000Z",
        clockOutAt: "2026-12-12T03:00:00.000Z",
        holidayDates: new Set(["2026-12-12"]),
        timeZone: "Australia/Sydney",
      }),
    ).toEqual([
      {
        date: "2026-12-12",
        startMinutes: 9 * 60,
        endMinutes: 14 * 60,
        isPublicHoliday: true,
        engagementKey: "2026-12-11T22:00:00.000Z|2026-12-12T03:00:00.000Z",
      },
    ]);
  });

  it("flags only the hours after a part-day holiday starts", () => {
    const partHolidayFrom = new Map([["2026-12-24", 19 * 60]]);
    expect(
      clockIntervalToAwardSlices({
        clockInAt: "2026-12-24T15:00:00.000Z",
        clockOutAt: "2026-12-24T23:00:00.000Z",
        holidayDates: new Set(),
        partHolidayFrom,
      }),
    ).toEqual([
      {
        date: "2026-12-24",
        startMinutes: 15 * 60,
        endMinutes: 19 * 60,
        isPublicHoliday: false,
        engagementKey: "2026-12-24T15:00:00.000Z|2026-12-24T23:00:00.000Z",
      },
      {
        date: "2026-12-24",
        startMinutes: 19 * 60,
        endMinutes: 23 * 60,
        isPublicHoliday: true,
        engagementKey: "2026-12-24T15:00:00.000Z|2026-12-24T23:00:00.000Z",
      },
    ]);
    expect(
      clockIntervalToAwardSlices({
        clockInAt: "2026-12-24T09:00:00.000Z",
        clockOutAt: "2026-12-24T17:00:00.000Z",
        holidayDates: new Set(),
        partHolidayFrom,
      }),
    ).toEqual([
      {
        date: "2026-12-24",
        startMinutes: 9 * 60,
        endMinutes: 17 * 60,
        isPublicHoliday: false,
        engagementKey: "2026-12-24T09:00:00.000Z|2026-12-24T17:00:00.000Z",
      },
    ]);
  });
});

describe("award pack extensions", () => {
  const retailLike: AwardPack = {
    ...fixturePack,
    casualOvertimeIncludesLoading: true,
    annualLeaveLoading: 0.175,
    overtime: [
      { afterHours: 0, multiplier: 1.5 },
      { afterHours: 3, multiplier: 2 },
    ],
  };

  it("pays annual leave with a 17.5% loading that counts as ordinary time", () => {
    const lines = interpretAward({
      pack: retailLike,
      classificationCode: "L1",
      employmentBasis: "full_time",
      slices: [],
      paidLeaveHours: [
        { hours: 7.6, kind: "annual_leave" },
        { hours: 7.6, kind: "leave" },
      ],
      allowanceCodes: [],
    });
    expect(lines.find((row) => row.code === "annual_leave")).toMatchObject({
      hours: 7.6,
      rate: 30,
      amount: 228,
    });
    expect(lines.find((row) => row.code === "leave_loading")).toMatchObject({
      name: "Annual leave loading",
      hours: 7.6,
      rate: 5.25,
      amount: 39.9,
      ordinaryTime: true,
      taxable: true,
    });
    expect(lines.find((row) => row.code === "paid_leave")).toMatchObject({ amount: 228 });
  });

  it("pays the leave loading on the exact percentage, not a rate rounded to cents", () => {
    const lines = interpretAward({
      pack: {
        ...retailLike,
        classifications: [{ code: "L3", name: "Level 3", hourlyRate: 31.11 }],
      },
      classificationCode: "L3",
      employmentBasis: "full_time",
      slices: [],
      paidLeaveHours: [{ hours: 22.8, kind: "annual_leave" }],
      allowanceCodes: [],
    });
    expect(lines.find((row) => row.code === "annual_leave")?.amount).toBe(709.31);
    expect(lines.find((row) => row.code === "leave_loading")).toMatchObject({
      rate: 5.4443,
      amount: 124.13,
    });
  });

  it("pays no leave loading when the pack has none", () => {
    const lines = interpretAward({
      pack: fixturePack,
      classificationCode: "L1",
      employmentBasis: "full_time",
      slices: [],
      paidLeaveHours: [{ hours: 7.6, kind: "annual_leave" }],
      allowanceCodes: [],
    });
    expect(lines.some((row) => row.code === "leave_loading")).toBe(false);
  });

  it("adds the casual loading to each overtime tier when the pack says so", () => {
    const lines = interpretAward({
      pack: retailLike,
      classificationCode: "L1",
      employmentBasis: "casual",
      slices: [
        { date: "2026-12-07", startMinutes: 6 * 60, endMinutes: 20 * 60, isPublicHoliday: false },
        { date: "2026-12-08", startMinutes: 6 * 60, endMinutes: 20 * 60, isPublicHoliday: false },
        { date: "2026-12-09", startMinutes: 6 * 60, endMinutes: 20 * 60, isPublicHoliday: false },
      ],
      paidLeaveHours: [],
      allowanceCodes: [],
    });
    const overtime = lines.filter((row) => row.code === "overtime");
    expect(overtime.map((row) => row.name)).toEqual(["Overtime (175%)", "Overtime (225%)"]);
    expect(overtime.map((row) => row.rate)).toEqual([52.5, 67.5]);
  });

  it("keeps casual overtime at the full-time rate without the flag", () => {
    const lines = interpretAward({
      pack: { ...retailLike, casualOvertimeIncludesLoading: undefined },
      classificationCode: "L1",
      employmentBasis: "casual",
      slices: [
        { date: "2026-12-07", startMinutes: 6 * 60, endMinutes: 20 * 60, isPublicHoliday: false },
        { date: "2026-12-08", startMinutes: 6 * 60, endMinutes: 20 * 60, isPublicHoliday: false },
        { date: "2026-12-09", startMinutes: 6 * 60, endMinutes: 20 * 60, isPublicHoliday: false },
      ],
      paidLeaveHours: [],
      allowanceCodes: [],
    });
    expect(lines.filter((row) => row.code === "overtime").map((row) => row.rate)).toEqual([45, 60]);
  });

  it("loads the new fields and rejects invalid ones", () => {
    const { checksum: _checksum, ...raw } = retailLike;
    expect(loadAwardPack({ ...raw, checksum: "x" })).toMatchObject({
      casualOvertimeIncludesLoading: true,
      annualLeaveLoading: 0.175,
    });
    expect(() => loadAwardPack({ ...raw, checksum: "x", annualLeaveLoading: 1.5 })).toThrow();
    expect(() =>
      loadAwardPack({ ...raw, checksum: "x", casualOvertimeIncludesLoading: "yes" }),
    ).toThrow();
  });
});
