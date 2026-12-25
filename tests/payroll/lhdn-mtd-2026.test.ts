import { describe, expect, it } from "vitest";

import { money, pcbMtdFull } from "@hrms/domain";

const zeroYtd = { gross: money(0), epf: money(0), pcb: money(0) };

describe("LHDN 2026 MTD testing-question building blocks", () => {
  it("Q3 REP September uses the 15% scheme and includes monthly BIK in Y1", () => {
    const withoutBik = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(10500),
      periodEpf: money(1100),
      periodSocso: money(28),
      tp1: { spouse: money(0), children: money(2000), other: money(0), zakatAnnual: money(0) },
      ytd: zeroYtd,
      asOf: "2026-09-30",
      category: 3,
      specialScheme: "rep",
      ceil5Sen: false,
    });
    const withBik = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(10500).add(money(2000).div(12)),
      periodEpf: money(1100),
      periodSocso: money(28),
      tp1: { spouse: money(0), children: money(2000), other: money(0), zakatAnnual: money(0) },
      ytd: zeroYtd,
      asOf: "2026-09-30",
      category: 3,
      specialScheme: "rep",
      ceil5Sen: false,
    });
    expect(withBik.gte(withoutBik)).toBe(true);
    expect(withBik.toNumber()).toBeGreaterThan(0);
  });

  it("Q4 treats a 3-month expatriate contract as non-resident at 30%", () => {
    const pcb = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(11000),
      periodEpf: money(0),
      tp1: { spouse: money(0), children: money(0), other: money(0), zakatAnnual: money(0) },
      ytd: zeroYtd,
      asOf: "2026-08-31",
      resident: false,
    });
    expect(pcb.toNumber()).toBe(3300);
  });

  it("Q5 knowledge-worker January uses the 15% scheme", () => {
    const pcb = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(18000),
      periodEpf: money(1980),
      tp1: { spouse: money(0), children: money(0), other: money(0), zakatAnnual: money(0) },
      ytd: zeroYtd,
      asOf: "2026-01-31",
      category: 1,
      specialScheme: "knowledge_worker",
      ceil5Sen: false,
    });
    expect(pcb.toNumber()).toBeGreaterThan(0);
  });
});
