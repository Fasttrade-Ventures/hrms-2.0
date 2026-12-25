import { describe, expect, it } from "vitest";

import { money } from "../money";
import { pcbMtdBreakdown, pcbMtdFull } from "./pcb-mtd";

const zeroTp1 = { spouse: money(0), children: money(0), other: money(0), zakatAnnual: money(0) };
const zeroYtd = { gross: money(0), epf: money(0), pcb: money(0) };

describe("pcbMtdFull", () => {
  it("RM4,000 single in January caps future EPF relief at RM4,000 (K2): P = 35,000", () => {
    const pcb = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(4000),
      periodEpf: money(480),
      tp1: zeroTp1,
      ytd: zeroYtd,
      asOf: "2026-01-15",
      ceil5Sen: false,
    });
    expect(pcb.toNumber()).toBe(16.66);
  });

  it("reduces PCB when zakat is declared on TP1", () => {
    const without = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(8000),
      periodEpf: money(880),
      tp1: zeroTp1,
      ytd: zeroYtd,
      asOf: "2026-01-15",
    });
    const withZakat = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(8000),
      periodEpf: money(880),
      tp1: { ...zeroTp1, zakatAnnual: money(1200) },
      ytd: zeroYtd,
      asOf: "2026-01-15",
    });
    expect(withZakat.lt(without)).toBe(true);
  });

  it("does not deduct MTD below RM10", () => {
    const pcb = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(4000),
      periodEpf: money(440),
      tp1: { ...zeroTp1, spouse: money(4000), children: money(4000) },
      ytd: zeroYtd,
      asOf: "2026-06-15",
      category: 2,
    });
    expect(pcb.toNumber()).toBe(0);
  });

  it("taxes non-residents at a flat 30%", () => {
    const pcb = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(8000),
      periodEpf: money(160),
      tp1: zeroTp1,
      ytd: zeroYtd,
      asOf: "2026-01-31",
      resident: false,
    });
    expect(pcb.toNumber()).toBe(2400);
  });

  it("offsets the current month's payroll zakat against MTD", () => {
    const input = {
      frequency: "monthly" as const,
      periodGross: money(6500),
      periodEpf: money(715),
      tp1: zeroTp1,
      ytd: zeroYtd,
      asOf: "2026-01-31",
    };
    const without = pcbMtdBreakdown(input);
    const withZakat = pcbMtdBreakdown({ ...input, zakatCurrent: money(100) });
    expect(without.total.sub(withZakat.total).toNumber()).toBe(100);
  });

  it("reduces PCB when SOCSO and EIS are annual reliefs", () => {
    const without = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(8000),
      periodEpf: money(880),
      tp1: zeroTp1,
      ytd: zeroYtd,
      asOf: "2026-01-15",
      ceil5Sen: false,
    });
    const withStatutory = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(8000),
      periodEpf: money(880),
      periodSocso: money(50),
      periodEis: money(8),
      tp1: zeroTp1,
      ytd: zeroYtd,
      asOf: "2026-01-15",
      ceil5Sen: false,
    });
    expect(withStatutory.lt(without)).toBe(true);
  });

  it("taxes a REP employee at 15% of chargeable income", () => {
    const standard = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(10500),
      periodEpf: money(1100),
      tp1: { ...zeroTp1, children: money(2000) },
      ytd: zeroYtd,
      asOf: "2026-09-30",
      category: 3,
      ceil5Sen: false,
    });
    const rep = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(10500),
      periodEpf: money(1100),
      tp1: { ...zeroTp1, children: money(2000) },
      ytd: zeroYtd,
      asOf: "2026-09-30",
      category: 3,
      specialScheme: "rep",
      ceil5Sen: false,
    });
    expect(rep.toNumber()).not.toBe(standard.toNumber());
    expect(rep.toNumber()).toBeGreaterThan(0);
  });

  it("supports weekly pay frequency", () => {
    const pcb = pcbMtdFull({
      frequency: "weekly",
      periodGross: money(3500),
      periodEpf: money(385),
      tp1: zeroTp1,
      ytd: zeroYtd,
      asOf: "2026-01-15",
      category: 1,
    });
    expect(pcb.toNumber()).toBeGreaterThan(0);
  });
});
