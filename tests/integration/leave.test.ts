import { describe, expect, it } from "vitest";

import { countWorkingDays } from "@hrms/domain";
import { leaveRequestDays } from "../../apps/web/src/lib/leave/request-days";

describe("leave working days", () => {
  it("excludes the selected holiday, not the following workday, from employee requests", () => {
    const holiday = ["2026-12-24"];
    expect(leaveRequestDays("2026-12-24", "2026-12-24", false, holiday)).toBe(0);
    expect(leaveRequestDays("2026-12-25", "2026-12-25", true, holiday)).toBe(0.5);
    expect(leaveRequestDays("2026-12-23", "2026-12-27", false, holiday)).toBe(2);
  });

  it("counts weekdays between two dates", () => {
    const days = countWorkingDays(new Date("2026-07-20"), new Date("2026-07-24"), {
      weekendMode: "sat_sun",
    });

    expect(days).toBe(5);
  });

  it("applies half-day reduction", () => {
    const days = countWorkingDays(new Date("2026-07-23"), new Date("2026-07-23"), {
      weekendMode: "sat_sun",
      halfDay: true,
    });

    expect(days).toBe(0.5);
  });
});
