import { describe, expect, it } from "vitest";

import {
  accountingLinesFromPayItems,
  toMyobTimesheetLines,
  toXeroEarningsLines,
  toXeroPayRunBody,
  xeroDate,
} from "./accounting-push";

const push = {
  provider: "xero_payroll_au" as const,
  periodStart: "2026-12-07",
  periodEnd: "2026-12-13",
  payrollCalendarId: "cal-1",
  lines: [
    { externalEmployeeId: "emp-1", earningCode: "ordinary", hours: 8, rate: 30, amount: 240 },
    { externalEmployeeId: "emp-1", earningCode: "meal", hours: null, rate: null, amount: 15 },
  ],
};

describe("accounting push mappers", () => {
  it("builds a Xero pay run and earnings lines", () => {
    expect(xeroDate("2026-12-07")).toBe(`/Date(${Date.parse("2026-12-07T00:00:00.000Z")})/`);
    expect(toXeroPayRunBody(push).PayRuns[0]).toEqual({
      PayrollCalendarID: "cal-1",
      PayRunPeriodStartDate: xeroDate("2026-12-07"),
      PayRunPeriodEndDate: xeroDate("2026-12-13"),
    });
    expect(toXeroEarningsLines(push.lines)).toEqual([
      { EarningsRateID: "ordinary", NumberOfUnits: 8, RatePerUnit: 30 },
      { EarningsRateID: "meal", NumberOfUnits: 1, RatePerUnit: 15 },
    ]);
  });

  it("requires a Xero calendar and groups MYOB lines by employee", () => {
    expect(() => toXeroPayRunBody({ ...push, payrollCalendarId: null })).toThrow("Xero payroll calendar is required.");
    expect(toMyobTimesheetLines({ ...push, provider: "myob_accountright" })).toEqual([{
      Employee: { UID: "emp-1" },
      StartDate: "2026-12-07",
      EndDate: "2026-12-13",
      Lines: [
        { PayrollCategory: { UID: "ordinary" }, Hours: 8, Amount: 240 },
        { PayrollCategory: { UID: "meal" }, Hours: 0, Amount: 15 },
      ],
    }]);
  });

  it("sends earnings, PAYG, and super as separate lines", () => {
    expect(accountingLinesFromPayItems([
      {
        externalEmployeeId: "emp-1",
        earnings: [{ code: "ordinary", hours: 8, rate: 30, amount: 240 }],
        paygWithholding: 40,
        superGuarantee: 28.8,
      },
    ])).toEqual([
      { externalEmployeeId: "emp-1", earningCode: "ordinary", hours: 8, rate: 30, amount: 240 },
      { externalEmployeeId: "emp-1", earningCode: "PAYG", hours: null, rate: null, amount: 40 },
      { externalEmployeeId: "emp-1", earningCode: "SUPER", hours: null, rate: null, amount: 28.8 },
    ]);
  });
});
