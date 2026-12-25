import { describe, expect, it } from "vitest";

import { buildStpPayEvent, serializeStpPayEvent, stpEarningBuckets } from "./stp";

const payee = {
  employeeNumber: "E1",
  taxFileNumber: "123456789",
  employmentBasis: "full_time" as const,
  taxFreeThreshold: true,
  studyLoan: false,
  paygScale: "standard",
  ordinaryTimeEarnings: 1000,
  overtime: 90,
  allowances: 15,
  paidLeave: 0,
  gross: 1105,
  paygWithholding: 80,
  superGuarantee: 120,
  superFundName: "Example Super",
  superUsi: "ABC0001AU",
  superMemberNumber: "99",
  bsb: "062000",
  bankAccountNumber: "12345678",
  incomeType: "SAW" as const,
  paidLeaveAnnual: 0,
  paidLeaveOther: 0,
  salarySacrifice: 0,
  lumpSum: 0,
};

describe("STP pay event", () => {
  it("serializes a pay event and rejects a short ABN or TFN", () => {
    const event = buildStpPayEvent({
      payerAbn: "51824753556",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      payees: [payee],
    });
    expect(JSON.parse(serializeStpPayEvent(event))).toMatchObject({ kind: "pay_event", payerAbn: "51824753556" });
    expect(() => buildStpPayEvent({ payerAbn: "123", periodStart: "2026-12-01", periodEnd: "2026-12-31", payees: [payee] })).toThrow(
      "Payer ABN must be 11 digits.",
    );
    expect(() => buildStpPayEvent({
      payerAbn: "51824753556",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      payees: [{ ...payee, taxFileNumber: "1234" }],
    })).toThrow("Tax file number for E1 must be 8 or 9 digits.");
  });
});

describe("STP earning buckets", () => {
  it("sums overtime, allowances, and named ordinary leave", () => {
    expect(stpEarningBuckets([
      { code: "ordinary", name: "Ordinary", amount: 1000 },
      { code: "ordinary", name: "Annual leave", amount: 200 },
      { code: "ordinary", name: "Personal leave", amount: 50 },
      { code: "overtime", name: "Overtime", amount: 90 },
      { code: "allowance", name: "Meal", amount: 15 },
    ])).toMatchObject({ overtime: 90, allowances: 15, paidLeave: 250, paidLeaveAnnual: 200, paidLeaveOther: 50 });
  });

  it("reports leave components and the annual leave loading as paid leave", () => {
    expect(stpEarningBuckets([
      { code: "ordinary", name: "Ordinary", amount: 1000 },
      { code: "annual_leave", name: "Annual leave", amount: 228 },
      { code: "leave_loading", name: "Annual leave loading", amount: 39.9 },
      { code: "paid_leave", name: "Paid leave", amount: 114 },
    ])).toMatchObject({ overtime: 0, allowances: 0, paidLeave: 381.9, paidLeaveAnnual: 267.9, paidLeaveOther: 114 });
  });

  it("rounds each bucket to cents", () => {
    expect(stpEarningBuckets([
      { code: "annual_leave", name: "Annual leave", amount: 709.31 },
      { code: "leave_loading", name: "Annual leave loading", amount: 124.03 },
    ]).paidLeave).toBe(833.34);
  });
});
