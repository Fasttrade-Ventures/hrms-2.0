import { money, roundCents, roundRinggit, type Money } from "../money";
import {
  lookupPaygWithholding,
  requirePaygSchedule,
  type PaygScale,
  type PaygSchedule,
} from "./au/payg";
import { requireSuperRate, superGuaranteeAmount } from "./au/super";
import {
  eisEmployee,
  eisEmployer,
  epfContributableWage,
  epfEmployee,
  epfEmployer,
  type EpfWageRounding,
} from "./malaysia-statutory";
import { pcbMtdFull } from "./pcb-mtd";
import { detectSocsoCategory, lookupSocsoContribution, type SocsoCategory } from "./socso";
import type { StatutoryRuleContext } from "./statutory-context";
import { DEFAULT_STATUTORY_RULES } from "./statutory-context";
import type { PayFrequency } from "./ytd";

export type OrganizationCountry = "MY" | "AU";

export function isMalaysia(country: string): boolean {
  return country === "MY";
}

export type ComponentFlags = {
  isEpf: boolean;
  isSocso: boolean;
  isEis: boolean;
  isPcb: boolean;
  isHrdf: boolean;
};

export type PayrunLine = {
  code: string;
  amount: Money;
  flags: ComponentFlags;
  /** Omitted means not ordinary time. */
  ordinaryTime?: boolean;
  /** Omitted means taxable. */
  taxable?: boolean;
};

export type EmployeePayrunInput = {
  lines: PayrunLine[];
  dateOfBirth: string;
  asOf: string;
  eisEligible: boolean;
  epfEmployeeRate: number;
  epfEmployerRate: number;
  voluntaryEpfExtraRate: number;
  socsoCategoryOverride?: SocsoCategory;
  frequency: PayFrequency;
  ytd: { gross: Money; epf: Money; pcb: Money; socso?: Money; eis?: Money };
  tp1: { zakatAnnual: Money; spouse: Money; children: Money; other: Money };
  zakatMonthly: Money;
  hrdfEnabled: boolean;
  hrdfRate: number;
  lindungEnabled: boolean;
  lindungRate: number;
  lindungEmployerRate: number;
  epfWageRounding?: EpfWageRounding;
  isForeignWorker?: boolean;
  maritalCategory?: "single" | "married";
  statutoryRules?: StatutoryRuleContext;
  pcbManualAmount?: Money | null;
  /** Organization country. Omitted means Malaysia. */
  country?: OrganizationCountry;
  /** Australian withholding. Omitted means PAYG and super stay zero. */
  au?: AuPayInput;
};

export type AuPayInput = {
  payDate: string;
  taxFreeThreshold: boolean;
  studyLoan: boolean;
  /** Omitted means scale 1 or 2 from the tax-free threshold claim. */
  paygScale?: PaygScale;
  paygSchedule: PaygSchedule;
  superRate: number;
  /** Gross paid earlier this income year; only Schedule 15 uses it. */
  priorPaymentsThisIncomeYear?: number;
};

export type EmployeePayrunResult = {
  gross: Money;
  epfWageBase: Money;
  socsoWageBase: Money;
  pcbWageBase: Money;
  epfEmployee: Money;
  epfEmployer: Money;
  socsoEmployee: Money;
  socsoEmployer: Money;
  eisEmployee: Money;
  eisEmployer: Money;
  pcb: Money;
  /** Always the LHDN auto amount, even when `pcb` is a manual override. */
  pcbAuto: Money;
  hrdfEmployer: Money;
  lindungEmployee: Money;
  lindungEmployer: Money;
  zakatDeduction: Money;
  anomalyFlags: string[];
  net: Money;
  requiresResolution: boolean;
  paygWithholding: Money;
  superGuarantee: Money;
  ordinaryTimeEarnings: Money;
};

function resolveEpfRates(
  contributable: Money,
  employeeRate: number,
  employerRate: number,
  isForeignWorker: boolean,
): { employeeRate: number; employerRate: number } {
  if (!isForeignWorker) {
    return { employeeRate, employerRate };
  }
  return {
    employeeRate: 2,
    employerRate: contributable.gt(5000) ? 13 : 12,
  };
}

function detectAnomalies(input: { gross: Money; epfEmployee: Money; net: Money }): string[] {
  const flags: string[] = [];
  if (input.net.lt(0)) flags.push("negative_net");
  if (input.gross.gt(0) && input.epfEmployee.div(input.gross).gt(0.2)) {
    flags.push("high_epf_rate");
  }
  return flags;
}

function sumFlagged(lines: PayrunLine[], flag: keyof ComponentFlags): Money {
  return lines.reduce(
    (total, line) => (line.flags[flag] ? total.add(line.amount) : total),
    money(0),
  );
}

function zeroAustralian(): {
  paygWithholding: Money;
  superGuarantee: Money;
  ordinaryTimeEarnings: Money;
} {
  return {
    paygWithholding: money(0),
    superGuarantee: money(0),
    ordinaryTimeEarnings: money(0),
  };
}

function sumLines(lines: PayrunLine[], include: (line: PayrunLine) => boolean): Money {
  return lines.reduce((total, line) => (include(line) ? total.add(line.amount) : total), money(0));
}

function australianTotals(input: EmployeePayrunInput): {
  paygWithholding: Money;
  superGuarantee: Money;
  ordinaryTimeEarnings: Money;
} {
  const au = input.au;
  if (!au) return zeroAustralian();
  const schedule = requirePaygSchedule([au.paygSchedule], au.payDate);
  const ordinaryTimeEarnings = sumLines(input.lines, (line) => line.ordinaryTime === true);
  const taxableEarnings = sumLines(input.lines, (line) => line.taxable !== false);
  const paygWithholding = lookupPaygWithholding({
    taxableEarnings: taxableEarnings.toNumber(),
    frequency: input.frequency,
    taxFreeThreshold: au.taxFreeThreshold,
    studyLoan: au.studyLoan,
    scale: au.paygScale,
    schedule,
    priorPaymentsThisIncomeYear: au.priorPaymentsThisIncomeYear,
  });
  const superRate = requireSuperRate(
    [{ effectiveFrom: au.payDate, effectiveTo: au.payDate, rate: au.superRate }],
    au.payDate,
  );
  return {
    ordinaryTimeEarnings,
    paygWithholding: money(paygWithholding),
    superGuarantee: money(superGuaranteeAmount(ordinaryTimeEarnings.toNumber(), superRate)),
  };
}

/**
 * Australian pay: no EPF, SOCSO, EIS, PCB, HRDF, Lindung, or zakat.
 * PAYG and super are calculated only when an Australian schedule is passed.
 * Super is accrued on ordinary time and is not deducted from net.
 */
function computeNonMalaysiaPayrun(input: EmployeePayrunInput): EmployeePayrunResult {
  const gross = input.lines.reduce((total, line) => total.add(line.amount), money(0));
  const australian = australianTotals(input);
  const net = input.au ? roundCents(gross.sub(australian.paygWithholding)) : roundCents(gross);

  return {
    gross,
    epfWageBase: gross,
    socsoWageBase: gross,
    pcbWageBase: gross,
    epfEmployee: money(0),
    epfEmployer: money(0),
    socsoEmployee: money(0),
    socsoEmployer: money(0),
    eisEmployee: money(0),
    eisEmployer: money(0),
    pcb: money(0),
    pcbAuto: money(0),
    hrdfEmployer: money(0),
    lindungEmployee: money(0),
    lindungEmployer: money(0),
    zakatDeduction: money(0),
    anomalyFlags: detectAnomalies({ gross, epfEmployee: money(0), net }),
    net,
    requiresResolution: net.lt(0),
    ...australian,
  };
}

export function computeEmployeePayrun(input: EmployeePayrunInput): EmployeePayrunResult {
  if (!isMalaysia(input.country ?? "MY")) {
    return computeNonMalaysiaPayrun(input);
  }
  const rules = input.statutoryRules ?? DEFAULT_STATUTORY_RULES;
  const gross = input.lines.reduce((total, line) => total.add(line.amount), money(0));
  const epfWageBase = sumFlagged(input.lines, "isEpf");
  const socsoWageBase = sumFlagged(input.lines, "isSocso");
  const pcbWageBase = sumFlagged(input.lines, "isPcb");
  const hrdfWageBase = sumFlagged(input.lines, "isHrdf");
  const statutoryBase = epfWageBase.gt(0) ? epfWageBase : gross;

  const contributable = epfContributableWage(statutoryBase, input.epfWageRounding ?? "none");
  const epfRates = resolveEpfRates(
    contributable,
    input.epfEmployeeRate + input.voluntaryEpfExtraRate,
    input.epfEmployerRate,
    input.isForeignWorker ?? false,
  );
  const epfEmp = epfEmployee(contributable, epfRates.employeeRate);
  const epfEr = epfEmployer(contributable, epfRates.employerRate);

  const socsoCategory =
    input.socsoCategoryOverride ?? detectSocsoCategory(input.dateOfBirth, input.asOf);
  const socsoWage = socsoWageBase.gt(0) ? socsoWageBase : statutoryBase;
  const socso = lookupSocsoContribution(socsoWage, socsoCategory, rules);

  const eisWage = socsoWageBase.gt(0) ? socsoWageBase : statutoryBase;
  const eisEmp = eisEmployee(eisWage, input.eisEligible, rules);
  const eisEr = eisEmployer(eisWage, input.eisEligible, rules);

  const pcbGross = pcbWageBase.gt(0) ? pcbWageBase : statutoryBase;
  const autoPcb = pcbMtdFull({
    frequency: input.frequency,
    periodGross: pcbGross,
    periodEpf: epfEmp,
    periodSocso: socso.employee,
    periodEis: eisEmp,
    tp1: input.tp1,
    ytd: input.ytd,
    asOf: input.asOf,
    maritalCategory: input.maritalCategory,
  });
  const pcb = input.pcbManualAmount != null ? input.pcbManualAmount : autoPcb;

  const hrdfBase = hrdfWageBase.gt(0) ? hrdfWageBase : statutoryBase;
  const hrdfEmployer = input.hrdfEnabled ? roundRinggit(hrdfBase.mul(input.hrdfRate)) : money(0);

  const lindungBase = socsoWage.gt(0) ? socsoWage : statutoryBase;
  const lindungEmployee = input.lindungEnabled
    ? roundRinggit(lindungBase.mul(input.lindungRate))
    : money(0);
  const lindungEmployer =
    input.lindungEnabled && input.lindungEmployerRate > 0
      ? roundRinggit(lindungBase.mul(input.lindungEmployerRate))
      : money(0);
  const zakatDeduction = input.zakatMonthly.gt(0) ? roundRinggit(input.zakatMonthly) : money(0);

  const baseDeductions = epfEmp
    .add(socso.employee)
    .add(eisEmp)
    .add(lindungEmployee)
    .add(zakatDeduction);
  const net = roundRinggit(gross.sub(baseDeductions.add(pcb)));
  const anomalyFlags = detectAnomalies({ gross, epfEmployee: epfEmp, net });

  return {
    gross,
    epfWageBase: statutoryBase,
    socsoWageBase: socsoWage,
    pcbWageBase: pcbGross,
    epfEmployee: epfEmp,
    epfEmployer: epfEr,
    socsoEmployee: socso.employee,
    socsoEmployer: socso.employer,
    eisEmployee: eisEmp,
    eisEmployer: eisEr,
    pcb,
    pcbAuto: autoPcb,
    hrdfEmployer,
    lindungEmployee,
    lindungEmployer,
    zakatDeduction,
    anomalyFlags,
    net,
    requiresResolution: net.lt(0),
    ...zeroAustralian(),
  };
}
