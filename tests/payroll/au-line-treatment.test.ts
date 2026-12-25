import { money, type PayrunLine } from "@hrms/domain";
import { describe, expect, it } from "vitest";

import {
  markRecomputedAuLines,
  markStoredRateLines,
  replaceBasicWithAward,
} from "../../apps/web/src/lib/payroll/au/award-pay";

const flags = { isEpf: false, isSocso: false, isEis: false, isPcb: false, isHrdf: false };
const line = (code: string, amount: number): PayrunLine => ({ code, amount: money(amount), flags });

describe("Australian pay line treatment", () => {
  it("keeps reimbursed claims out of PAYG and overtime and claims out of super", () => {
    const marked = markStoredRateLines([
      line("BASIC", 7083.33),
      line("OT_PAY", 129.06),
      line("CLAIM_REIMB", 103),
      line("CLAIM_TAXABLE", 40),
    ]);
    expect(marked.map((row) => [row.code, row.ordinaryTime, row.taxable])).toEqual([
      ["BASIC", true, true],
      ["OT_PAY", false, true],
      ["CLAIM_REIMB", false, false],
      ["CLAIM_TAXABLE", false, true],
    ]);
  });

  it("counts penalties for ordinary hours as ordinary time when recomputing stored lines", () => {
    const marked = markRecomputedAuLines([
      line("ordinary", 500),
      line("saturday_penalty", 150),
      line("overtime", 90),
      line("CLAIM_REIMB", 20),
    ]);
    expect(marked.map((row) => [row.code, row.ordinaryTime, row.taxable])).toEqual([
      ["ordinary", true, true],
      ["saturday_penalty", true, true],
      ["overtime", false, true],
      ["CLAIM_REIMB", false, false],
    ]);
  });

  it("keeps reimbursed claims out of PAYG for award employees", () => {
    const lines = replaceBasicWithAward(
      [line("BASIC", 1000), line("CLAIM_REIMB", 50)],
      [{ ...line("ordinary", 1200), ordinaryTime: true, taxable: true }],
    );
    expect(lines.map((row) => [row.code, row.taxable])).toEqual([
      ["ordinary", true],
      ["CLAIM_REIMB", false],
    ]);
  });
});
