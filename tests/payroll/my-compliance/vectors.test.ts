/**
 * Malaysian statutory payroll vectors from the compliance audit. Each case runs through the same path
 * as a live payrun (feed proration and component flags, `build-compute-input`, `computeEmployeePayrun`)
 * and must match the independent reference in ./reference.ts to the sen.
 */
import { describe, expect, it } from "vitest";

import {
  calendarDaysInPeriod,
  computeOtPay,
  employedCalendarDays,
  money,
  PAYROLL_SEED_COMPONENTS,
  pcbMtdFull,
  prorateMonthlySalary,
  unpaidLeaveDeduction,
  type ComponentFlags,
  type PayrunLine,
} from "@hrms/domain";

import { computeEmployeePayrunFromRows } from "@/lib/payroll/build-compute-input";

import {
  eaIncompleteMonth,
  eaOvertime,
  eisReference,
  epfReference,
  epfSchedule,
  lindungReference,
  pcbReference,
  socsoReference,
} from "./reference";

function flagsFor(code: string): ComponentFlags {
  const seed = PAYROLL_SEED_COMPONENTS.find((component) => component.code === code);
  if (!seed) throw new Error(`No seed component ${code}`);
  return { isEpf: seed.isEpf, isSocso: seed.isSocso, isEis: seed.isEis, isPcb: seed.isPcb, isHrdf: seed.isHrdf };
}

/** Reference PCB actually withheld Jan-Mar for RM5,000/month single, so both engines start from the same X. */
const V17_YTD_PCB = (() => {
  let x = 0;
  let lp = 0;
  for (let m = 1; m <= 3; m += 1) {
    const r = pcbReference({
      category: 1, children: 0, month: m, ytdGross: 5000 * (m - 1), ytdEpf: 550 * (m - 1), ytdPcb: x,
      ytdZakat: 0, ytdLp: lp, Y1: 5000, K1: 550, LP1: 34.65, zakatCurrent: 0,
    });
    x += r.total;
    lp += 34.65;
  }
  return Math.round(x * 100) / 100;
})();

type Case = {
  id: string;
  label: string;
  basic: number;
  age: number;
  citizenship: "citizen" | "pr" | "foreign";
  resident?: boolean;
  marital?: "single" | "married";
  spouseWorking?: boolean;
  children?: number;
  zakatMonthly?: number;
  zakatAnnualTp1?: number;
  bonus?: number;
  otHours?: number;
  otMultiplier?: number;
  unpaidDays?: number;
  joinDate?: string;
  periodStart?: string;
  periodEnd?: string;
  ytd?: { gross: number; epf: number; pcb: number; socso: number; eis: number; lp: number; normalMonthly: number };
  lindungOptedOut?: boolean;
};

const cases: Case[] = [
  { id: "V01", label: "Min wage RM1,700 citizen 30 single", basic: 1700, age: 30, citizenship: "citizen" },
  { id: "V02", label: "RM3,000 citizen single", basic: 3000, age: 30, citizenship: "citizen" },
  { id: "V03", label: "RM4,999.50 citizen single", basic: 4999.5, age: 30, citizenship: "citizen" },
  { id: "V04", label: "RM5,000 citizen single", basic: 5000, age: 30, citizenship: "citizen" },
  { id: "V05", label: "RM5,000.01 citizen single", basic: 5000.01, age: 30, citizenship: "citizen" },
  { id: "V06", label: "RM6,000 citizen single", basic: 6000, age: 30, citizenship: "citizen" },
  { id: "V07", label: "RM6,500 citizen single", basic: 6500, age: 30, citizenship: "citizen" },
  { id: "V08", label: "RM12,000 citizen single", basic: 12000, age: 30, citizenship: "citizen" },
  { id: "V09", label: "RM25,000 citizen single", basic: 25000, age: 30, citizenship: "citizen" },
  { id: "V10", label: "RM1,710 citizen (between EPF bands)", basic: 1710, age: 30, citizenship: "citizen" },
  { id: "V11", label: "RM5,000 citizen age 62", basic: 5000, age: 62, citizenship: "citizen" },
  { id: "V12", label: "RM3,000 PR age 62", basic: 3000, age: 62, citizenship: "pr" },
  { id: "V13", label: "RM1,700 foreign worker age 30", basic: 1700, age: 30, citizenship: "foreign" },
  { id: "V14", label: "RM6,000 foreign worker age 30", basic: 6000, age: 30, citizenship: "foreign" },
  { id: "V15", label: "RM6,500 married, spouse not working, 2 children", basic: 6500, age: 35, citizenship: "citizen", marital: "married", spouseWorking: false, children: 2 },
  { id: "V16", label: "RM6,500 single, zakat RM100/month", basic: 6500, age: 35, citizenship: "citizen", zakatMonthly: 100 },
  {
    id: "V17",
    label: "RM5,000 + RM10,000 bonus in April (Jan-Mar YTD)",
    basic: 5000,
    age: 35,
    citizenship: "citizen",
    bonus: 10000,
    periodStart: "2026-04-01",
    periodEnd: "2026-04-30",
    ytd: { gross: 15000, epf: 1650, pcb: V17_YTD_PCB, socso: 74.25, eis: 29.7, lp: 103.95, normalMonthly: 5000 },
  },
  { id: "V16b", label: "RM6,500 single, zakat RM100/month + RM1,200 zakat paid outside payroll (TP1)", basic: 6500, age: 35, citizenship: "citizen", zakatMonthly: 100, zakatAnnualTp1: 1200 },
  { id: "V24", label: "RM4,350 married, spouse not working, 0 children (KA2 rebate)", basic: 4350, age: 35, citizenship: "citizen", marital: "married", spouseWorking: false },
  { id: "V18", label: "RM3,000 + 10h OT @1.5x", basic: 3000, age: 30, citizenship: "citizen", otHours: 10, otMultiplier: 1.5 },
  { id: "V19", label: "RM3,000, 2 days unpaid leave (Jan, 31 days)", basic: 3000, age: 30, citizenship: "citizen", unpaidDays: 2 },
  { id: "V20", label: "RM3,000, joined Wed 10 Jun, no prior income", basic: 3000, age: 30, citizenship: "citizen", joinDate: "2026-06-10", periodStart: "2026-06-01", periodEnd: "2026-06-30" },
  { id: "V21", label: "RM8,000 non-resident expatriate", basic: 8000, age: 40, citizenship: "foreign", resident: false },
  { id: "V22", label: "RM12,000 joined 1 Jul, no prior income (mid-year)", basic: 12000, age: 30, citizenship: "citizen", joinDate: "2026-07-01", periodStart: "2026-07-01", periodEnd: "2026-07-31" },
  { id: "V23", label: "RM8,000 citizen, LINDUNG 24 Jam (July 2026, not opted out)", basic: 8000, age: 30, citizenship: "citizen", periodStart: "2026-07-01", periodEnd: "2026-07-31" },
  { id: "V25", label: "RM8,000 citizen opted out of LINDUNG 24 Jam (July 2026)", basic: 8000, age: 30, citizenship: "citizen", periodStart: "2026-07-01", periodEnd: "2026-07-31", lindungOptedOut: true },
  { id: "V26", label: "RM2,500 foreign worker, LINDUNG 24 Jam mandatory (Aug 2026)", basic: 2500, age: 28, citizenship: "foreign", periodStart: "2026-08-01", periodEnd: "2026-08-31", lindungOptedOut: true },
  { id: "V27", label: "RM4,000 PR age 45", basic: 4000, age: 45, citizenship: "pr" },
  { id: "V28", label: "RM3,500 married, spouse working, 1 child (KA3)", basic: 3500, age: 33, citizenship: "citizen", marital: "married", spouseWorking: true, children: 1 },
];

function dobForAge(age: number, asOf: string): string {
  return `${Number(asOf.slice(0, 4)) - age}-01-15`;
}

function daysInMonth(iso: string): number {
  const [y, m] = iso.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function systemResult(c: Case) {
  const periodStart = c.periodStart ?? "2026-01-01";
  const periodEnd = c.periodEnd ?? "2026-01-31";
  const joinDate = c.joinDate ?? "2020-01-01";
  const divisor = calendarDaysInPeriod(periodStart, periodEnd);
  const basic = money(c.basic);
  const lines: PayrunLine[] = [
    {
      code: "BASIC",
      amount: prorateMonthlySalary(basic, employedCalendarDays(joinDate, periodStart, periodEnd), divisor),
      flags: flagsFor("BASIC"),
    },
  ];
  if (c.otHours) {
    lines.push({ code: "OT_PAY", amount: computeOtPay(c.otHours, c.otMultiplier ?? 1.5, basic, 26, null, 8), flags: flagsFor("OT_PAY") });
  }
  if (c.bonus) lines.push({ code: "BONUS", amount: money(c.bonus), flags: flagsFor("BONUS") });
  if (c.unpaidDays) {
    lines.push({
      code: "DED_UNPAID_LEAVE",
      amount: unpaidLeaveDeduction(basic, c.unpaidDays, divisor).mul(-1),
      flags: flagsFor("DED_UNPAID_LEAVE"),
    });
  }
  return computeEmployeePayrunFromRows({
    country: "MY",
    lines,
    frequency: "monthly",
    asOf: periodEnd,
    profile: {
      date_of_birth: dobForAge(c.age, periodEnd),
      citizenship: c.citizenship,
      tax_resident: c.resident ?? true,
      marital_status: c.marital ?? "single",
      epf_employee_rate: 11,
      epf_employer_rate: 13,
      eis_eligible: true,
      lindung_opted_out: c.lindungOptedOut ?? false,
    },
    taxProfile: {
      marital_status: c.marital ?? "single",
      spouse_working: c.spouseWorking ?? null,
      zakat_monthly: c.zakatMonthly ?? 0,
      zakat_annual: c.zakatAnnualTp1 ?? 0,
    },
    dependents: Array.from({ length: c.children ?? 0 }, () => ({ dependent_type: "child" })),
    ytd: c.ytd
      ? {
          ytd_gross: c.ytd.gross,
          ytd_epf_employee: c.ytd.epf,
          ytd_pcb: c.ytd.pcb,
          ytd_socso_employee: c.ytd.socso,
          ytd_eis_employee: c.ytd.eis,
        }
      : null,
  });
}

function referenceResult(c: Case) {
  const periodStart = c.periodStart ?? "2026-01-01";
  const periodEnd = c.periodEnd ?? "2026-01-31";
  const month = Number(periodEnd.slice(5, 7));
  const joinDate = c.joinDate ?? "2020-01-01";
  const dim = daysInMonth(periodEnd);
  const joinDay = joinDate > periodStart ? Number(joinDate.slice(8, 10)) : 1;
  const daysEmployed = dim - joinDay + 1 - (c.unpaidDays ?? 0);
  const basicEarned = daysEmployed >= dim ? c.basic : eaIncompleteMonth(c.basic, daysEmployed, dim);
  const ot = c.otHours ? eaOvertime(c.basic, c.otHours, c.otMultiplier ?? 1.5) : 0;
  const bonus = c.bonus ?? 0;
  const gross = Math.round((basicEarned + ot + bonus) * 100) / 100;
  const schedule = epfSchedule({ citizenship: c.citizenship, age: c.age });
  const epf = epfReference(basicEarned + bonus, schedule, (c.ytd?.normalMonthly ?? c.basic) <= 5000);
  const epfNormal = epfReference(basicEarned, schedule);
  const socsoWages = basicEarned + ot;
  const socso = socsoReference(socsoWages, c.age >= 60 ? "cat2" : "cat1");
  const eis = eisReference(socsoWages, c.citizenship !== "foreign" && c.age < 60 && c.age >= 18);
  const lindungApplies =
    periodEnd >= "2026-06-01" && (c.citizenship === "foreign" || periodEnd < "2026-07-01" || !c.lindungOptedOut);
  const lindung = lindungApplies ? lindungReference(socsoWages) : 0;
  const ytdLp = c.ytd?.lp ?? 0;
  const lp1 = Math.max(0, Math.min(350 - ytdLp, socso.employee + eis.employee));
  const category: 1 | 2 | 3 = c.marital === "married" ? (c.spouseWorking === false ? 2 : 3) : 1;
  const pcb = pcbReference({
    category,
    children: c.children ?? 0,
    month,
    ytdGross: c.ytd?.gross ?? 0,
    ytdEpf: c.ytd?.epf ?? 0,
    ytdPcb: c.ytd?.pcb ?? 0,
    // Zakat paid outside payroll and declared on TP1 is accumulated zakat (Z).
    ytdZakat: c.zakatAnnualTp1 ?? 0,
    ytdLp,
    Y1: basicEarned + ot,
    K1: epfNormal.employee,
    Yt: bonus || undefined,
    Kt: bonus ? epf.employee - epfNormal.employee : undefined,
    LP1: lp1,
    zakatCurrent: c.zakatMonthly ?? 0,
    resident: c.resident,
  });
  const net = gross - epf.employee - socso.employee - eis.employee - pcb.total - lindung - (c.zakatMonthly ?? 0);
  return {
    gross,
    epfEe: epf.employee,
    epfEr: epf.employer,
    socsoEe: socso.employee,
    socsoEr: socso.employer,
    eisEe: eis.employee,
    eisEr: eis.employer,
    pcb: Math.round(pcb.total * 100) / 100,
    lindungEe: lindung,
    net: Math.round(net * 100) / 100,
  };
}

describe("Malaysian statutory payroll vectors", () => {
  it.each(cases)("$id $label", (c) => {
    const sys = systemResult(c);
    const actual = {
      gross: sys.gross.toNumber(),
      epfEe: sys.epfEmployee.toNumber(),
      epfEr: sys.epfEmployer.toNumber(),
      socsoEe: sys.socsoEmployee.toNumber(),
      socsoEr: sys.socsoEmployer.toNumber(),
      eisEe: sys.eisEmployee.toNumber(),
      eisEr: sys.eisEmployer.toNumber(),
      pcb: sys.pcb.toNumber(),
      lindungEe: sys.lindungEmployee.toNumber(),
      net: sys.net.toNumber(),
    };
    expect(actual).toEqual(referenceResult(c));
    expect(sys.requiresResolution).toBe(false);
  });

  it("pins published amounts the reference must keep producing", () => {
    expect(referenceResult(cases.find((c) => c.id === "V01")!)).toMatchObject({ epfEe: 187, epfEr: 221, socsoEe: 8.25, eisEe: 3.3 });
    expect(referenceResult(cases.find((c) => c.id === "V05")!)).toMatchObject({ epfEe: 561, epfEr: 612 });
    expect(referenceResult(cases.find((c) => c.id === "V13")!)).toMatchObject({ epfEe: 34, epfEr: 34, eisEe: 0 });
    expect(referenceResult(cases.find((c) => c.id === "V23")!)).toMatchObject({ lindungEe: 44.65 });
  });
});

describe("LHDN 2026 specification worked example (KA3, 3 children, RM5,500/month)", () => {
  const examples = [
    { id: "L01", month: 1, ytd: [0, 0, 0], expected: 110.0 },
    { id: "L02", month: 2, ytd: [5500, 605, 110], expected: 110.0 },
    { id: "L03", month: 3, ytd: [11000, 1210, 220], lp: 300, expected: 108.2 },
    // RM300 TP1 relief claimed in March plus another RM300 in April.
    { id: "L04", month: 4, ytd: [16500, 1815, 328.2], lp: 600, bonus: 8250, bonusEpf: 908, expected: 833.7 },
  ];
  it.each(examples)("$id month $month", (e) => {
    const pcb = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(5500),
      periodEpf: money(605),
      periodAdditional: money(e.bonus ?? 0),
      periodAdditionalEpf: money(e.bonusEpf ?? 0),
      periodSocso: money(0),
      periodEis: money(0),
      tp1: { spouse: money(0), children: money(6000), other: money(e.lp ?? 0), zakatAnnual: money(0) },
      ytd: { gross: money(e.ytd[0]!), epf: money(e.ytd[1]!), pcb: money(e.ytd[2]!) },
      asOf: `2026-${String(e.month).padStart(2, "0")}-28`,
      category: 3,
    });
    expect(pcb.toNumber()).toBe(e.expected);
  });
});

describe("LHDN 2027 specification worked example (Budget 2027 bands, RM12,000 individual relief)", () => {
  const examples = [
    { id: "L27-01", month: 1, ytd: [0, 0, 0], lp: 0, expected: 95.0 },
    { id: "L27-02", month: 2, ytd: [5500, 605, 95], lp: 0, expected: 95.0 },
    { id: "L27-03", month: 3, ytd: [11000, 1210, 190], lp: 300, expected: 93.2 },
    { id: "L27-04", month: 4, ytd: [16500, 1815, 283.2], lp: 600, bonus: 8250, bonusEpf: 908, expected: 668.7 },
  ];
  it.each(examples)("$id month $month", (e) => {
    const pcb = pcbMtdFull({
      frequency: "monthly",
      periodGross: money(5500),
      periodEpf: money(605),
      periodAdditional: money(e.bonus ?? 0),
      periodAdditionalEpf: money(e.bonusEpf ?? 0),
      tp1: { spouse: money(0), children: money(6000), other: money(e.lp), zakatAnnual: money(0) },
      ytd: { gross: money(e.ytd[0]!), epf: money(e.ytd[1]!), pcb: money(e.ytd[2]!) },
      asOf: `2027-${String(e.month).padStart(2, "0")}-28`,
      category: 3,
    });
    expect(pcb.toNumber()).toBe(e.expected);
  });
});
