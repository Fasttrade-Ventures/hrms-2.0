import { describe, expect, it } from "vitest";

import { checkInBody, checkInIsDue } from "./check-in";

describe("check-ins", () => {
  it("is due when none exists or the interval has passed", () => {
    expect(checkInIsDue({ lastCheckInOn: null, today: "2026-12-05", intervalDays: 14 })).toBe(true);
    expect(
      checkInIsDue({ lastCheckInOn: "2026-11-21", today: "2026-12-05", intervalDays: 14 }),
    ).toBe(true);
    expect(
      checkInIsDue({ lastCheckInOn: "2026-12-01", today: "2026-12-05", intervalDays: 14 }),
    ).toBe(false);
  });

  it("is not due for a note from the last 13 days", () => {
    expect(
      checkInIsDue({ lastCheckInOn: "2026-11-22", today: "2026-12-05", intervalDays: 14 }),
    ).toBe(false);
  });

  it("rejects an empty note and a zero interval", () => {
    expect(checkInBody("  Shipped the roster view.  ")).toBe("Shipped the roster view.");
    expect(() => checkInBody("  ")).toThrow("Check-in note is required.");
    expect(() =>
      checkInIsDue({ lastCheckInOn: null, today: "2026-12-05", intervalDays: 0 }),
    ).toThrow("Check-in interval must be at least 1 day.");
  });

  it("rejects a note longer than 2000 characters", () => {
    expect(checkInBody("a".repeat(2000))).toBe("a".repeat(2000));
    expect(() => checkInBody(` ${"a".repeat(2001)} `)).toThrow(
      "Check-in note must be 2000 characters or fewer.",
    );
  });
});
