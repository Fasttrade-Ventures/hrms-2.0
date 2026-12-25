import { describe, expect, it } from "vitest";

import { aggregateOtPayByEmployee, eaDayTypeFor } from "../../apps/web/src/lib/payroll/feeds/overtime";

describe("Malaysian overtime by Employment Act day type", () => {
  const holidays = ["2026-08-31"];
  const calendar = { holidays, weekendModeByEmployee: new Map([["e1", "sat_sun" as const]]) };

  it("classifies normal, rest and public holiday dates", () => {
    const set = new Set(holidays);
    expect(eaDayTypeFor("2026-07-15", "sat_sun", set)).toBe("normal");
    expect(eaDayTypeFor("2026-07-18", "sat_sun", set)).toBe("rest_day");
    expect(eaDayTypeFor("2026-07-17", "fri_sat", set)).toBe("rest_day");
    expect(eaDayTypeFor("2026-08-31", "sat_sun", set)).toBe("public_holiday");
  });

  it("pays at least the statutory public holiday rate (2 x ORP, then 3x hourly)", () => {
    const totals = aggregateOtPayByEmployee(
      [{ employee_id: "e1", hours: 10, rate_type: "1.5", work_date: "2026-08-31" }],
      [{ employeeId: "e1", joinDate: "2025-01-01", monthlyBasic: 2600 }],
      "MY",
      8,
      calendar,
    );
    expect(totals.get("e1")).toBe(275);
  });

  it("keeps the requested rate when it is higher than the statutory one", () => {
    const totals = aggregateOtPayByEmployee(
      [{ employee_id: "e1", hours: 2, rate_type: "2", work_date: "2026-07-15" }],
      [{ employeeId: "e1", joinDate: "2025-01-01", monthlyBasic: 2600 }],
      "MY",
      8,
      calendar,
    );
    expect(totals.get("e1")).toBe(50);
  });

  it("leaves pay above RM4,000 at the requested rate", () => {
    const totals = aggregateOtPayByEmployee(
      [{ employee_id: "e1", hours: 8, rate_type: "1.5", work_date: "2026-08-31" }],
      [{ employeeId: "e1", joinDate: "2025-01-01", monthlyBasic: 5200 }],
      "MY",
      8,
      calendar,
    );
    expect(totals.get("e1")).toBe(300);
  });
});
