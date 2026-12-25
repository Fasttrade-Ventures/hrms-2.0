import { describe, expect, it } from "vitest";

import { money } from "../money";
import { buildMyTerminationPay } from "./my-termination";

describe("Malaysian termination final pay", () => {
  const base = {
    joinDate: "2019-06-01",
    lastWorkingDate: "2026-06-01",
    monthlyBasic: money(2600),
    unusedLeaveDays: 5,
    terminationKind: "layoff" as const,
    noticeMode: "in_lieu" as const,
    includeTerminationBenefit: true,
  };

  it("pays unused leave, notice in lieu and the 20-day benefit, with LHDN exemption", () => {
    const result = buildMyTerminationPay(base);
    expect(result.unusedLeavePay.toNumber()).toBe(500);
    expect(result.noticeWeeks).toBe(8);
    expect(result.noticePay.toNumber()).toBe(4800);
    expect(result.terminationBenefit.toNumber()).toBe(14000);
    expect(result.compensationGross.toNumber()).toBe(18800);
    // 7 completed years × RM10,000 = RM70,000, so the whole compensation is exempt.
    expect(result.compensationExempt.toNumber()).toBe(18800);
    expect(result.compensationTaxable.toNumber()).toBe(0);
    expect(result.lines.map((line) => line.code)).toEqual([
      "LEAVE_ENCASHMENT",
      "COMPENSATION_EXEMPT",
      "COMPENSATION_EXEMPT",
    ]);
    const leave = result.lines.find((line) => line.code === "LEAVE_ENCASHMENT");
    expect(leave?.flags).toEqual({ isEpf: true, isSocso: true, isEis: true, isPcb: true, isHrdf: false });
  });

  it("does not pay termination benefit on resignation or above RM4,000", () => {
    expect(
      buildMyTerminationPay({ ...base, terminationKind: "resignation", noticeMode: "served" }).terminationBenefit.toNumber(),
    ).toBe(0);
    expect(
      buildMyTerminationPay({ ...base, monthlyBasic: money(6500) }).terminationBenefit.toNumber(),
    ).toBe(0);
    expect(
      buildMyTerminationPay({
        ...base,
        monthlyBasic: money(6500),
        firstScheduleManualWorker: true,
      }).terminationBenefit.gt(0),
    ).toBe(true);
  });

  it("taxes compensation above the RM10,000 per completed year exemption", () => {
    const result = buildMyTerminationPay({
      ...base,
      joinDate: "2025-06-01",
      lastWorkingDate: "2026-06-01",
      unusedLeaveDays: 0,
    });
    // 1 completed year: 10 days × RM100 × 12/12 = RM1,000 benefit; 4 weeks notice.
    expect(result.terminationBenefit.toNumber()).toBe(1000);
    expect(result.compensationExempt.toNumber()).toBe(result.compensationGross.toNumber());
    expect(result.compensationTaxable.toNumber()).toBe(0);

    const short = buildMyTerminationPay({
      ...base,
      joinDate: "2025-08-01",
      lastWorkingDate: "2026-06-01",
      unusedLeaveDays: 0,
    });
    expect(short.compensationExempt.toNumber()).toBe(0);
    expect(short.lines.some((line) => line.code === "NOTICE_IN_LIEU")).toBe(true);
    const notice = short.lines.find((line) => line.code === "NOTICE_IN_LIEU");
    expect(notice?.flags.isEpf).toBe(false);
    expect(notice?.flags.isSocso).toBe(true);
  });
});
