import { describe, expect, it } from "vitest";

import { aggregateOtPayByEmployee } from "../../apps/web/src/lib/payroll/feeds/overtime";

describe("aggregateOtPayByEmployee for Australian organizations", () => {
  const rows = [{ employee_id: "e1", hours: 2, rate_type: "1.5" }];

  it("pays salaried overtime at the 38-hour weekly rate", () => {
    const totals = aggregateOtPayByEmployee(
      rows,
      [{ employeeId: "e1", joinDate: "2026-07-01", monthlyBasic: 8666.67 }],
      "AU",
    );
    expect(totals.get("e1")).toBe(157.89);
  });

  it("pays hourly overtime at the stored hourly rate", () => {
    const totals = aggregateOtPayByEmployee(
      rows,
      [{ employeeId: "e1", joinDate: "2026-07-01", monthlyBasic: 0, payBasis: "hourly", hourlyRate: 42 }],
      "AU",
    );
    expect(totals.get("e1")).toBe(126);
  });

  it("prefers the overtime rate override", () => {
    const totals = aggregateOtPayByEmployee(
      rows,
      [{ employeeId: "e1", joinDate: "2026-07-01", monthlyBasic: 8666.67, hourlyRate: 42, otHourlyRate: 50 }],
      "AU",
    );
    expect(totals.get("e1")).toBe(150);
  });

  it("keeps the Malaysian formula by default", () => {
    const totals = aggregateOtPayByEmployee(rows, [
      { employeeId: "e1", joinDate: "2026-07-01", monthlyBasic: 5200 },
    ]);
    expect(totals.get("e1")).toBe(75);
  });

  it("pays Malaysian hourly and daily staff from their own rate", () => {
    const totals = aggregateOtPayByEmployee(
      [...rows, { employee_id: "e2", hours: 2, rate_type: "1.5" }],
      [
        { employeeId: "e1", joinDate: "2026-07-01", monthlyBasic: 0, payBasis: "hourly", hourlyRate: 12 },
        { employeeId: "e2", joinDate: "2026-07-01", monthlyBasic: 0, payBasis: "daily", dailyRate: 90 },
      ],
      "MY",
      7.5,
    );
    expect(totals.get("e1")).toBe(36);
    expect(totals.get("e2")).toBe(36);
  });
});
