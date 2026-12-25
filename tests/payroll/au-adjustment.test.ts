import { money, type EmployeePayrunResult, type PayrunLine } from "@hrms/domain";
import { describe, expect, it } from "vitest";

import {
  adjustmentLines,
  adjustmentResult,
  fullLinesFromAdjustment,
  isAdjustmentNeeded,
  type PaidForPeriod,
} from "../../apps/web/src/lib/payroll/au/adjustment";
import { incomeYearStart } from "../../apps/web/src/lib/payroll/au/statutory";

const flags = { isEpf: false, isSocso: false, isEis: false, isPcb: false, isHrdf: false };
const line = (code: string, amount: number): PayrunLine => ({ code, amount: money(amount), flags });

function result(values: Partial<Record<"gross" | "net" | "payg" | "super" | "ote", number>>) {
  const zero = money(0);
  return {
    gross: money(values.gross ?? 0),
    epfWageBase: zero,
    socsoWageBase: zero,
    pcbWageBase: zero,
    epfEmployee: zero,
    epfEmployer: zero,
    socsoEmployee: zero,
    socsoEmployer: zero,
    eisEmployee: zero,
    eisEmployer: zero,
    pcb: zero,
    pcbAuto: zero,
    hrdfEmployer: zero,
    lindungEmployee: zero,
    lindungEmployer: zero,
    zakatDeduction: zero,
    anomalyFlags: [],
    net: money(values.net ?? 0),
    requiresResolution: false,
    paygWithholding: money(values.payg ?? 0),
    superGuarantee: money(values.super ?? 0),
    ordinaryTimeEarnings: money(values.ote ?? 0),
  } satisfies EmployeePayrunResult;
}

const paid: PaidForPeriod = {
  gross: 1000,
  net: 850,
  paygWithholding: 150,
  superGuarantee: 0,
  ordinaryTimeEarnings: 0,
  amountByCode: new Map([
    ["BASIC", 1000],
    ["DED_PCB", 0],
  ]),
};

describe("Australian adjustment runs", () => {
  it("pays the difference between the full period and what was already paid", () => {
    const full = [line("ordinary", 900), line("saturday_penalty", 200), line("ordinary", 100)];
    expect(adjustmentLines(full, paid).map((row) => [row.code, row.amount.toNumber()])).toEqual([
      ["ordinary", 1000],
      ["saturday_penalty", 200],
      ["BASIC", -1000],
    ]);
    const adjusted = adjustmentResult(
      result({ gross: 1200, net: 990, payg: 210, super: 144, ote: 1200 }),
      paid,
    );
    expect(adjusted.gross.toNumber()).toBe(200);
    expect(adjusted.net.toNumber()).toBe(140);
    expect(adjusted.paygWithholding.toNumber()).toBe(60);
    expect(adjusted.superGuarantee.toNumber()).toBe(144);
    expect(adjusted.ordinaryTimeEarnings.toNumber()).toBe(1200);
    expect(adjusted.requiresResolution).toBe(false);
  });

  it("flags an adjustment that would take pay back", () => {
    const adjusted = adjustmentResult(result({ gross: 900, net: 780, payg: 120 }), paid);
    expect(adjusted.gross.toNumber()).toBe(-100);
    expect(adjusted.anomalyFlags).toContain("adjustment_recovers_pay");
    expect(adjusted.anomalyFlags).toContain("negative_net");
    expect(adjusted.requiresResolution).toBe(true);
  });

  it("skips employees with nothing owed and rebuilds full lines for an edit", () => {
    const same = adjustmentResult(result({ gross: 1000, net: 850, payg: 150 }), paid);
    expect(isAdjustmentNeeded(same, adjustmentLines([line("BASIC", 1000)], paid))).toBe(false);
    const rebuilt = fullLinesFromAdjustment([line("ordinary", 1000), line("BASIC", -1000)], paid);
    expect(rebuilt.map((row) => [row.code, row.amount.toNumber()])).toEqual([
      ["ordinary", 1000],
      ["BASIC", 0],
    ]);
    expect(
      fullLinesFromAdjustment([line("ordinary", 50)], paid).map((row) => [
        row.code,
        row.amount.toNumber(),
      ]),
    ).toEqual([
      ["ordinary", 50],
      ["BASIC", 1000],
    ]);
  });

  it("starts the income year on 1 July", () => {
    expect(incomeYearStart("2026-12-31")).toBe("2026-07-01");
    expect(incomeYearStart("2027-06-30")).toBe("2026-07-01");
    expect(incomeYearStart("2027-07-01")).toBe("2027-07-01");
  });
});
