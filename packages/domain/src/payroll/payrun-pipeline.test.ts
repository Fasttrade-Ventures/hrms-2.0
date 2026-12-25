import { describe, expect, it } from "vitest";

import { money, roundCents } from "../money";
import { computeEmployeePayrun, isMalaysia } from "./payrun-pipeline";

const flags = { isEpf: true, isSocso: true, isEis: true, isPcb: true, isHrdf: true };

const baseInput = {
  lines: [{ code: "BASIC", amount: money(5000), flags }],
  dateOfBirth: "1990-05-01",
  asOf: "2026-07-31",
  eisEligible: true,
  epfEmployeeRate: 11,
  epfEmployerRate: 13,
  voluntaryEpfExtraRate: 0,
  frequency: "monthly" as const,
  ytd: { gross: money(0), epf: money(0), pcb: money(0) },
  tp1: { zakatAnnual: money(0), spouse: money(0), children: money(0), other: money(0) },
  zakatMonthly: money(0),
  hrdfEnabled: false,
  hrdfRate: 0.01,
  lindungOptedOut: true,
};

function expectedNetWithPcb(
  result: ReturnType<typeof computeEmployeePayrun>,
  pcb: ReturnType<typeof money>,
) {
  const baseDeductions = result.epfEmployee
    .add(result.socsoEmployee)
    .add(result.eisEmployee)
    .add(result.lindungEmployee)
    .add(result.zakatDeduction);
  return roundCents(result.gross.sub(baseDeductions.add(pcb)));
}

describe("computeEmployeePayrun", () => {
  it("adds monthly BIK and living accommodation to PCB wages only", () => {
    const high = {
      ...baseInput,
      lindungOptedOut: true,
      lines: [{ code: "BASIC", amount: money(12000), flags }],
    };
    const without = computeEmployeePayrun(high);
    const withBik = computeEmployeePayrun({
      ...high,
      bikAnnual: money(12000),
      livingAccommodationAnnual: money(6000),
    });
    expect(withBik.gross.toNumber()).toBe(without.gross.toNumber());
    expect(withBik.pcb.gt(without.pcb)).toBe(true);
  });

  it("excludes EIS for a domestic worker", () => {
    const result = computeEmployeePayrun({ ...baseInput, domesticWorker: true, lindungOptedOut: true });
    expect(result.eisEmployee.toNumber()).toBe(0);
    expect(result.eisEmployer.toNumber()).toBe(0);
  });

  it("computes statutory stack for basic salary", () => {
    const result = computeEmployeePayrun(baseInput);

    expect(result.gross.toNumber()).toBe(5000);
    expect(result.epfEmployee.toNumber()).toBeGreaterThan(0);
    expect(result.socsoEmployee.toNumber()).toBeGreaterThan(0);
    expect(result.pcb.toNumber()).toBeGreaterThanOrEqual(0);
    expect(result.net.lte(result.gross)).toBe(true);
  });

  it("deducts LINDUNG 24 Jam from the PERKESO band table on the SOCSO wage", () => {
    const without = computeEmployeePayrun(baseInput);
    const withLindung = computeEmployeePayrun({ ...baseInput, lindungOptedOut: false });

    expect(withLindung.lindungEmployee.toNumber()).toBe(37.15);
    expect(withLindung.lindungEmployer.toNumber()).toBe(0);
    expect(withLindung.net.toNumber()).toBe(without.net.sub(37.15).toNumber());
  });

  it("deducts monthly zakat after statutory deductions", () => {
    const without = computeEmployeePayrun(baseInput);
    const withZakat = computeEmployeePayrun({ ...baseInput, zakatMonthly: money(100) });

    expect(withZakat.zakatDeduction.toNumber()).toBe(100);
    expect(withZakat.net.toNumber()).toBe(without.net.toNumber() - 100);
  });

  it("lowers PCB when child reliefs are applied", () => {
    const january = { ...baseInput, asOf: "2026-01-31", pcbCategory: 3 as const };
    const withoutChildren = computeEmployeePayrun(january);
    const withChildren = computeEmployeePayrun({
      ...january,
      tp1: { ...baseInput.tp1, children: money(4000) },
    });
    expect(withChildren.pcb.lt(withoutChildren.pcb)).toBe(true);
  });

  it("uses pcbManualAmount instead of auto PCB when set", () => {
    const auto = computeEmployeePayrun(baseInput);
    const manual = computeEmployeePayrun({
      ...baseInput,
      pcbManualAmount: money(350),
    });

    expect(auto.pcb.toNumber()).not.toBe(350);
    expect(manual.pcb.toNumber()).toBe(350);
    expect(manual.pcbAuto.toNumber()).toBe(auto.pcb.toNumber());
    expect(manual.gross.toNumber()).toBe(auto.gross.toNumber());
    expect(manual.net.toNumber()).toBe(expectedNetWithPcb(manual, money(350)).toNumber());
  });

  it("allows pcbManualAmount of zero", () => {
    const manual = computeEmployeePayrun({
      ...baseInput,
      pcbManualAmount: money(0),
    });

    expect(manual.pcb.toNumber()).toBe(0);
    expect(manual.net.toNumber()).toBe(expectedNetWithPcb(manual, money(0)).toNumber());
  });

  it("falls back to auto PCB when pcbManualAmount is null or omitted", () => {
    const omitted = computeEmployeePayrun(baseInput);
    const explicitNull = computeEmployeePayrun({
      ...baseInput,
      pcbManualAmount: null,
    });

    expect(explicitNull.pcb.toNumber()).toBe(omitted.pcb.toNumber());
  });

  it("does not deduct lindung or zakat for an Australian pay run", () => {
    const result = computeEmployeePayrun({
      ...baseInput,
      country: "AU",
      lindungOptedOut: false,
      zakatMonthly: money(100),
    });
    expect(result.lindungEmployee.toNumber()).toBe(0);
    expect(result.zakatDeduction.toNumber()).toBe(0);
    expect(result.net.toNumber()).toBe(5000);
    expect(result.epfEmployee.toNumber()).toBe(0);
  });

  it("skips Malaysian statutory when the organization country is AU", () => {
    const result = computeEmployeePayrun({ ...baseInput, country: "AU" });
    expect(result.epfEmployee.toNumber()).toBe(0);
    expect(result.epfEmployer.toNumber()).toBe(0);
    expect(result.socsoEmployee.toNumber()).toBe(0);
    expect(result.socsoEmployer.toNumber()).toBe(0);
    expect(result.eisEmployee.toNumber()).toBe(0);
    expect(result.eisEmployer.toNumber()).toBe(0);
    expect(result.pcb.toNumber()).toBe(0);
    expect(result.pcbAuto.toNumber()).toBe(0);
    expect(result.hrdfEmployer.toNumber()).toBe(0);
    expect(result.gross.toNumber()).toBe(5000);
  });

  it("flags missing date of birth and citizenship for review instead of guessing", () => {
    const result = computeEmployeePayrun({ ...baseInput, dateOfBirth: null, citizenship: null });
    expect(result.anomalyFlags).toEqual(expect.arrayContaining(["missing_date_of_birth", "missing_citizenship"]));
    expect(result.requiresResolution).toBe(true);
  });

  it("puts first-time SOCSO contributors aged 55+ in the Second Category (employer only)", () => {
    const result = computeEmployeePayrun({ ...baseInput, socsoFirstContributionAfter55: true });
    expect(result.socsoEmployee.toNumber()).toBe(0);
    expect(result.socsoEmployer.toNumber()).toBeGreaterThan(0);
  });

  it("adds elected EPF above the Third Schedule amount", () => {
    const statutory = computeEmployeePayrun({ ...baseInput, lines: [{ code: "BASIC", amount: money(4000), flags }] });
    const elected = computeEmployeePayrun({
      ...baseInput,
      lines: [{ code: "BASIC", amount: money(4000), flags }],
      epfEmployeeRate: 12,
      voluntaryEpfExtraRate: 1,
    });
    expect(statutory.epfEmployee.toNumber()).toBe(440);
    expect(elected.epfEmployee.toNumber()).toBe(520);
    expect(elected.epfEmployer.toNumber()).toBe(statutory.epfEmployer.toNumber());
  });

  it("rounds net pay to the sen", () => {
    const result = computeEmployeePayrun({ ...baseInput, lines: [{ code: "BASIC", amount: money(3333.33), flags }] });
    expect(result.net.decimalPlaces()).toBeLessThanOrEqual(2);
    expect(result.net.toNumber()).toBe(
      result.gross.sub(result.epfEmployee).sub(result.socsoEmployee).sub(result.eisEmployee).sub(result.pcb).toNumber(),
    );
  });

  it("treats an omitted country as MY", () => {
    const result = computeEmployeePayrun({ ...baseInput, country: "MY" });
    expect(result.epfEmployee.toNumber()).toBeGreaterThan(0);
    expect(result.socsoEmployee.toNumber()).toBeGreaterThan(0);
  });

  it("withholds PAYG and accrues super when an Australian schedule is passed", () => {
    const result = computeEmployeePayrun({
      ...baseInput,
      country: "AU",
      lines: [{
        code: "ordinary",
        amount: money(1000),
        flags,
        ordinaryTime: true,
        taxable: true,
      }],
      au: {
        payDate: "2026-12-04",
        taxFreeThreshold: true,
        studyLoan: false,
        superRate: 0.12,
        paygSchedule: {
          sourceUrl: "https://example.test/payg-fixture",
          effectiveFrom: "2026-07-01",
          effectiveTo: "2027-06-30",
          checksum: "fixture",
          weekly: {
            withTaxFreeThreshold: [{ upTo: 2000, withholding: 80 }],
            noTaxFreeThreshold: [{ upTo: 2000, withholding: 80 }],
          },
          biweekly: {
            withTaxFreeThreshold: [{ upTo: 4000, withholding: 80 }],
            noTaxFreeThreshold: [{ upTo: 4000, withholding: 80 }],
          },
          monthly: {
            withTaxFreeThreshold: [{ upTo: 8000, withholding: 80 }],
            noTaxFreeThreshold: [{ upTo: 8000, withholding: 80 }],
          },
          studyLoanWeeklyExtra: [{ upTo: 8000, withholding: 0 }],
          studyLoanBiweeklyExtra: [{ upTo: 8000, withholding: 0 }],
          studyLoanMonthlyExtra: [{ upTo: 8000, withholding: 0 }],
        },
      },
    });
    expect(result.ordinaryTimeEarnings.toNumber()).toBe(1000);
    expect(result.paygWithholding.toNumber()).toBe(80);
    expect(result.superGuarantee.toNumber()).toBe(120);
    expect(result.net.toNumber()).toBe(920);
    expect(result.pcb.toNumber()).toBe(0);
  });
});

describe("isMalaysia", () => {
  it("is true only for MY", () => {
    expect(isMalaysia("MY")).toBe(true);
    expect(isMalaysia("AU")).toBe(false);
    expect(isMalaysia("SG")).toBe(false);
    expect(isMalaysia("")).toBe(false);
  });
});

describe("Employment Act checks in the payrun pipeline", () => {
  const eaInput = (basic: number, extraLines: typeof baseInput.lines = []) => ({
    ...baseInput,
    lines: [{ code: "BASIC", amount: money(basic), flags }, ...extraLines],
  });

  it("adds no flags when no Employment Act context is given", () => {
    const result = computeEmployeePayrun(eaInput(1500));
    expect(result.anomalyFlags).not.toContain("below_minimum_wage");
  });

  it("blocks approval for pay below the RM1,700 minimum wage", () => {
    const result = computeEmployeePayrun({ ...eaInput(1500), employmentAct: { monthlyBasic: 1500 } });
    expect(result.anomalyFlags).toContain("below_minimum_wage");
    expect(result.requiresResolution).toBe(true);
    const ok = computeEmployeePayrun({ ...eaInput(1700), employmentAct: { monthlyBasic: 1700 } });
    expect(ok.anomalyFlags).not.toContain("below_minimum_wage");
  });

  it("blocks approval when non-statutory deductions exceed 50% of wages", () => {
    const advance = [{ code: "DED_ADVANCE", amount: money(-1600), flags: { ...flags, isEpf: false, isSocso: false, isEis: false, isPcb: false, isHrdf: false } }];
    const result = computeEmployeePayrun({ ...eaInput(3000, advance), employmentAct: { monthlyBasic: 3000 } });
    expect(result.anomalyFlags).toContain("deduction_cap_exceeded");
    expect(result.requiresResolution).toBe(true);
  });

  it("warns, without blocking, on overtime over 104 hours and late payment", () => {
    const result = computeEmployeePayrun({
      ...eaInput(3000),
      employmentAct: { monthlyBasic: 3000, overtimeHours: 110, periodEnd: "2026-07-31", payDate: "2026-08-10" },
    });
    expect(result.anomalyFlags).toEqual(expect.arrayContaining(["overtime_limit_exceeded", "late_wage_payment"]));
    expect(result.requiresResolution).toBe(false);
  });
});
