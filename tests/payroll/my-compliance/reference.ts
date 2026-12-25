/**
 * Independent reference implementation of Malaysian statutory payroll rules, written for the
 * compliance audit and kept as the test oracle (not used by the application). Each function cites its primary source.
 *
 * - EPF: EPF Act 1991 Third Schedule (version effective 1 Oct 2025 wages),
 *   https://www.kwsp.gov.my/documents/d/guest/jadual-ketiga-bi-1-oct-2025
 * - SOCSO / LINDUNG 24 Jam: PERKESO "New contribution rate including SKBBK",
 *   https://www.perkeso.gov.my/images/lindung/lindung-24-jam/NewContributionRateIncludingSKBBK.pdf
 * - EIS: PERKESO Act 800 rate table,
 *   https://www.perkeso.gov.my/images/dokumen/151124-Rate%20Contribution%20ACT%20800.pdf
 * - PCB/MTD: LHDN "Specification for MTD Calculations Using Computerised Calculation for 2026",
 *   https://www.hasil.gov.my/wp-content/uploads/spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf
 */
import bandsJson from "./perkeso-official-bands.json";

type Band = {
  no: number;
  maxWage: number | null;
  cat1Employer: number;
  cat1Employee: number;
  cat2Employer: number;
  lindung24Employee: number;
  eis: number;
};
const BANDS = bandsJson.bands as Band[];

const ceil = (x: number) => Math.ceil(Math.round(x * 1e6) / 1e6);
const trunc2 = (x: number) => Math.trunc(Math.round(x * 1e6) / 1e4) / 100;

export type EpfSchedule = "A" | "C" | "E" | "F";

/** Third Schedule part selection. */
export function epfSchedule(input: {
  citizenship: "citizen" | "pr" | "foreign";
  age: number;
}): EpfSchedule {
  if (input.citizenship === "foreign") return "F";
  if (input.age >= 60) return input.citizenship === "citizen" ? "E" : "C";
  return "A";
}

/**
 * EPF contributions per Third Schedule. Wages <= RM5,000 use RM20 bands, RM5,000.01-RM20,000 use
 * RM100 bands; contribution = rate x band upper limit, rounded up to the next ringgit (this reproduces
 * the printed table, e.g. RM1,700.01-1,720 -> 224/190). Wages > RM20,000 use exact percentage.
 * `normallyAtOrBelow5000` applies the bonus note (employer keeps 13% / 6.5%).
 */
export function epfReference(
  wages: number,
  schedule: EpfSchedule,
  normallyAtOrBelow5000 = false,
): { employee: number; employer: number } {
  if (wages <= 10) return { employee: 0, employer: 0 };
  if (schedule === "F") return { employee: ceil(wages * 0.02), employer: ceil(wages * 0.02) };
  const rates = {
    A: { low: [0.13, 0.11], high: [0.12, 0.11] },
    C: { low: [0.065, 0.055], high: [0.06, 0.055] },
    E: { low: [0.04, 0], high: [0.04, 0] },
  }[schedule];
  let base: number;
  let [er, ee] = rates.high;
  if (wages <= 5000) {
    base = Math.ceil(wages / 20) * 20;
    [er, ee] = rates.low;
  } else if (wages <= 20000) {
    base = Math.ceil(wages / 100) * 100;
  } else {
    base = wages;
  }
  if (wages > 5000 && normallyAtOrBelow5000) {
    er = rates.low[0];
    base = wages > 20000 ? wages : base;
  }
  return { employee: ceil(base * ee), employer: ceil(base * er) };
}

function band(wages: number): Band {
  return BANDS.find((b) => b.maxWage === null || wages <= b.maxWage) ?? BANDS[BANDS.length - 1]!;
}

/** SOCSO: First Category (<60, incl. foreign workers since 1 Jul 2024) / Second Category (60+). */
export function socsoReference(wages: number, category: "cat1" | "cat2") {
  if (wages <= 0) return { employee: 0, employer: 0 };
  const b = band(wages);
  return category === "cat1"
    ? { employee: b.cat1Employee, employer: b.cat1Employer }
    : { employee: 0, employer: b.cat2Employer };
}

export function eisReference(wages: number, eligible: boolean) {
  if (!eligible || wages <= 0) return { employee: 0, employer: 0 };
  const b = band(wages);
  return { employee: b.eis, employer: b.eis };
}

/** LINDUNG 24 Jam (SKBBK) employee share, from 1 Jun 2026 (0.75% phase). */
export function lindungReference(wages: number) {
  if (wages <= 0) return 0;
  return band(wages).lindung24Employee;
}

/** LHDN Table 1 (YA2026, unchanged since YA2023). */
const TABLE1: Array<[number, number, number, number, number]> = [
  // [P from, M, R, B cat1&3, B cat2]
  [5001, 5000, 0.01, -400, -800],
  [20001, 20000, 0.03, -250, -650],
  [35001, 35000, 0.06, 600, 600],
  [50001, 50000, 0.11, 1500, 1500],
  [70001, 70000, 0.19, 3700, 3700],
  [100001, 100000, 0.25, 9400, 9400],
  [400001, 400000, 0.26, 84400, 84400],
  [600001, 600000, 0.28, 136400, 136400],
  [2000001, 2000000, 0.3, 528400, 528400],
];

function taxOnP(P: number, category: 1 | 2 | 3): number {
  if (P <= 5000) return 0;
  let row = TABLE1[0]!;
  for (const r of TABLE1) if (P > r[1]) row = r;
  const [, M, R, B1, B2] = row;
  return (P - M) * R + (category === 2 ? B2 : B1);
}

export type PcbRefInput = {
  category: 1 | 2 | 3;
  children: number;
  /** Month of payment 1..12. */
  month: number;
  /** Accumulated gross normal + additional remuneration before current month (Y). */
  ytdGross: number;
  /** Accumulated EPF before current month (K). */
  ytdEpf: number;
  /** Accumulated PCB before current month (X). */
  ytdPcb: number;
  /** Accumulated zakat before current month (Z). */
  ytdZakat: number;
  /** Accumulated optional deductions (∑LP) incl. SOCSO/EIS already claimed. */
  ytdLp: number;
  Y1: number;
  K1: number;
  Yt?: number;
  Kt?: number;
  /** Current-month optional deductions (LP1), e.g. SOCSO+EIS (capped at RM350/yr in total). */
  LP1: number;
  zakatCurrent: number;
  resident?: boolean;
};

/** LHDN computerised MTD for normal (+ additional) remuneration, incl. E. Terms & Conditions. */
export function pcbReference(i: PcbRefInput): {
  normal: number;
  additional: number;
  total: number;
  P: number;
} {
  if (i.resident === false) {
    const v = trunc2((i.Y1 + (i.Yt ?? 0)) * 0.3);
    return { normal: v, additional: 0, total: v, P: 0 };
  }
  const n = 12 - i.month;
  const D = 9000;
  const S = i.category === 2 ? 4000 : 0;
  const QC = i.category === 1 ? 0 : 2000 * i.children;
  const cap = 4000;
  const remainingCap = (Kt: number) => Math.max(0, cap - i.ytdEpf - i.K1 - Kt);
  const K1capped = Math.min(i.K1, Math.max(0, cap - i.ytdEpf));
  const K2 = (Kt: number) => (n > 0 ? Math.min(i.K1, trunc2(remainingCap(Kt) / n)) : 0);
  const reliefs = D + S + QC + i.ytdLp + i.LP1;
  const Pnormal = trunc2(
    i.ytdGross - Math.min(i.ytdEpf, cap) + (i.Y1 - K1capped) + (i.Y1 - K2(0)) * n - reliefs,
  );
  const ceil5 = (x: number) => Math.ceil(Math.round(x * 100) / 5) * 5 / 100;
  const mtdRaw = trunc2((taxOnP(Pnormal, i.category) - (i.ytdZakat + i.ytdPcb)) / (n + 1));
  const mtdNormal = Math.max(0, mtdRaw);
  let normal = ceil5(mtdNormal);
  if (normal < 10) normal = 0;
  let net = normal - i.zakatCurrent;
  if (net < 0) net = 0;
  if (!i.Yt) return { normal: net, additional: 0, total: net, P: Pnormal };

  const Kt = Math.min(i.Kt ?? 0, Math.max(0, cap - i.ytdEpf - K1capped));
  const totalMtdYear = i.ytdPcb + normal * (n + 1);
  const Pfull = trunc2(
    i.ytdGross - Math.min(i.ytdEpf, cap) + (i.Y1 - K1capped) + (i.Y1 - K2(Kt)) * n + (i.Yt - Kt) - reliefs,
  );
  const totalTax = trunc2(taxOnP(Pfull, i.category));
  let additional = ceil5(Math.max(0, totalTax - (totalMtdYear + i.ytdZakat)));
  if (additional < 10) additional = 0;
  return { normal: net, additional, total: net + additional, P: Pfull };
}

/** EA 1955 s.18A incomplete month: monthly rate / days in month x days worked. */
export function eaIncompleteMonth(monthly: number, daysWorked: number, daysInMonth: number) {
  return Math.round((monthly / daysInMonth) * daysWorked * 100) / 100;
}

/** EA 1955 s.60A(3)/s.60I: hourly rate = (monthly / 26) / normal daily hours. */
export function eaOvertime(monthly: number, hours: number, multiplier: number, dailyHours = 8) {
  return Math.round((monthly / 26 / dailyHours) * hours * multiplier * 100) / 100;
}
