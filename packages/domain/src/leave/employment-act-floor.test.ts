import { describe, expect, it } from "vitest";

import { applyEaLeaveFloor, eaLeaveKindForName, eaStatutoryLeaveFloor } from "./employment-act";

describe("Employment Act leave floor", () => {
  it("maps leave type names to statutory kinds", () => {
    expect(eaLeaveKindForName("Annual Leave")).toBe("annual");
    expect(eaLeaveKindForName("Medical Leave")).toBe("sick");
    expect(eaLeaveKindForName("Hospitalisation Leave")).toBe("hospitalisation");
    expect(eaLeaveKindForName("Compassionate Leave")).toBeNull();
  });

  it("uses 8/12/16 annual and 14/18/22 sick days by years of service", () => {
    expect(eaStatutoryLeaveFloor("annual", "2023-01-01", "2026-06-30")).toBe(12);
    expect(eaStatutoryLeaveFloor("annual", "2020-01-01", "2026-06-30")).toBe(16);
    expect(eaStatutoryLeaveFloor("sick", "2024-01-01", "2026-06-30")).toBe(18);
    expect(eaStatutoryLeaveFloor("sick", "2018-01-01", "2026-06-30")).toBe(22);
    expect(eaStatutoryLeaveFloor("hospitalisation", "2026-01-01", "2026-06-30")).toBe(60);
  });

  it("pro-rates first-year annual leave by completed months", () => {
    expect(eaStatutoryLeaveFloor("annual", "2026-01-01", "2026-07-01")).toBe(4);
    expect(eaStatutoryLeaveFloor("annual", "2026-01-15", "2026-03-10")).toBe(1);
  });

  it("only lifts entitlements below the floor", () => {
    const base = { joinDate: "2020-01-01", asOf: "2026-06-30" };
    expect(applyEaLeaveFloor({ ...base, leaveTypeName: "Annual Leave", configuredDays: 12 })).toBe(16);
    expect(applyEaLeaveFloor({ ...base, leaveTypeName: "Annual Leave", configuredDays: 20 })).toBe(20);
    expect(applyEaLeaveFloor({ ...base, leaveTypeName: "Compassionate Leave", configuredDays: 3 })).toBe(3);
  });
});
