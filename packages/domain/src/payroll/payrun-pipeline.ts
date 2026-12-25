import { money, roundCents, type Money } from "../money";
import {
  lookupPaygWithholding,
  requirePaygSchedule,
  type PaygScale,
  type PaygSchedule,
} from "./au/payg";
import { australianMinimumWageFlags } from "./au/minimum-wage";
import { paydaySuperDueDate, requireSuperRate, superGuaranteeWithAnnualCap } from "./au/super";
import {
  eisEmployee,
  eisEmployer,
  epfEmployee,
  epfEmployer,
  epfSchedulePart,
  epfThirdSchedule,
  hrdfLevy,
  isEisCovered,
  isLindungCovered,
  lindungEmployeeContribution,
  statutoryAgeForMonth,
} from "./malaysia-statutory";
import type { Citizenship } from "./citizenship";
import { eaCheckPayrollCompliance } from "./employment-act-rules";
import { pcbMtdBreakdown, type PcbCategory } from "./pcb-mtd";
import { lookupSocsoContribution, type SocsoCategory } from "./socso";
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
  /** Bonus, arrears, commission: LHDN additional remuneration. Omitted means decided by `code`. */
  additionalRemuneration?: boolean;
  hours?: number | null;
  rate?: number | null;
};

/** Component codes LHDN treats as additional remuneration (Yt) rather than normal monthly pay. */
export const MY_ADDITIONAL_REMUNERATION_CODES: ReadonlySet<string> = new Set([
  "BONUS",
  "BACKPAY",
  "ARREARS",
  "COMMISSION",
  "GRATUITY",
  "LEAVE_ENCASHMENT",
  "NOTICE_IN_LIEU",
  "TERMINATION_BENEFIT",
]);

function isAdditionalRemuneration(line: PayrunLine): boolean {
  return line.additionalRemuneration ?? MY_ADDITIONAL_REMUNERATION_CODES.has(line.code);
}

export type EmployeePayrunInput = {
  lines: PayrunLine[];
  /** Null means unknown: computed as under 60 and flagged for review. */
  dateOfBirth: string | null;
  asOf: string;
  /** Profile opt-out only; age and citizenship rules still apply. */
  eisEligible: boolean;
  /** Employee's elected EPF rate; only the part above the Third Schedule rate is added. */
  epfEmployeeRate: number;
  /** Employer EPF rate; only the part above 13% is added on top of the Third Schedule. */
  epfEmployerRate: number;
  voluntaryEpfExtraRate: number;
  socsoCategoryOverride?: SocsoCategory;
  /** First SOCSO-covered employment began at 55 or older: Second Category (employment injury) only. */
  socsoFirstContributionAfter55?: boolean;
  frequency: PayFrequency;
  ytd: { gross: Money; epf: Money; pcb: Money; socso?: Money; eis?: Money; zakat?: Money };
  tp1: { zakatAnnual: Money; spouse: Money; children: Money; other: Money };
  zakatMonthly: Money;
  hrdfEnabled: boolean;
  hrdfRate: number;
  /** Malaysian employee who opted out of LINDUNG 24 Jam on Portal Lindung Faedah. */
  lindungOptedOut?: boolean;
  isForeignWorker?: boolean;
  /** Omitted means foreign when `isForeignWorker`, otherwise citizen. Null means unknown: computed as citizen and flagged. */
  citizenship?: Citizenship | null;
  /** Omitted means resident for tax. */
  taxResident?: boolean;
  /** LHDN PCB category. Omitted means 3 when married, otherwise 1. */
  pcbCategory?: PcbCategory;
  maritalCategory?: "single" | "married";
  statutoryRules?: StatutoryRuleContext;
  pcbManualAmount?: Money | null;
  /** Annual BIK used only for PCB Y1 (LHDN: monthly amount = annual / 12). */
  bikAnnual?: Money;
  /** Annual VOLA used only for PCB Y1. */
  livingAccommodationAnnual?: Money;
  pcbSpecialScheme?: "rep" | "knowledge_worker" | "c_suite" | null;
  domesticWorker?: boolean;
  /** Organization country. Omitted means Malaysia. */
  country?: OrganizationCountry;
  /** Australian withholding. Omitted means PAYG and super stay zero. */
  au?: AuPayInput;
  /** Malaysia: Employment Act checks (minimum wage, s.24 deduction cap, 104-hour OT, s.19 pay date). */
  employmentAct?: EmploymentActContext;
};

export type EmploymentActContext = {
  monthlyBasic: number;
  payBasis?: string;
  hourlyRate?: number | null;
  dailyRate?: number | null;
  workDaysPerWeek?: number;
  overtimeHours?: number;
  periodEnd?: string;
  payDate?: string;
};

/** Flags that block approval until HR resolves them. */
const EMPLOYMENT_ACT_BLOCKING = new Set(["below_minimum_wage", "deduction_cap_exceeded"]);

/** Non-statutory deductions (advances, loans, other) entered as negative pay lines. */
function nonStatutoryDeductions(lines: PayrunLine[]): Money {
  return lines.reduce(
    (total, line) =>
      line.code.startsWith("DED_") && line.code !== "DED_UNPAID_LEAVE" && line.amount.lt(0)
        ? total.add(line.amount.abs())
        : total,
    money(0),
  );
}

function employmentActFlags(input: EmployeePayrunInput, gross: Money): string[] {
  const context = input.employmentAct;
  if (!context) return [];
  const deductions = nonStatutoryDeductions(input.lines);
  return eaCheckPayrollCompliance({
    ...context,
    grossWages: gross.add(deductions).toNumber(),
    nonStatutoryDeductions: deductions.toNumber(),
    monthlyOvertimeHours: context.overtimeHours,
  }).map((warning) => warning.code);
}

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
  /** Ordinary time earnings already paid this income year, for the maximum contribution base. */
  yearToDateOrdinaryTimeEarnings?: number;
  hourlyRate?: number | null;
  awardHourlyRate?: number | null;
  weeklyPay?: number | null;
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

const STANDARD_EMPLOYEE_EPF_RATE = 11;
const STANDARD_EMPLOYER_EPF_RATE = 13;

/** Third Schedule amount plus any elected rate above the standard 11% / 13%. */
function epfContribution(input: {
  wage: Money;
  normalWage: Money;
  citizenship: Citizenship;
  age: number;
  employeeRate: number;
  employerRate: number;
  voluntaryExtraRate: number;
  parts?: StatutoryRuleContext["epfParts"];
}): { employee: Money; employer: Money } {
  const part = epfSchedulePart(input.citizenship, input.age);
  const statutory = epfThirdSchedule({
    wage: input.wage,
    part,
    normalWage: input.normalWage,
    parts: input.parts,
  });
  const employeeExtra =
    Math.max(0, input.employeeRate - STANDARD_EMPLOYEE_EPF_RATE) + Math.max(0, input.voluntaryExtraRate);
  const employerExtra = Math.max(0, input.employerRate - STANDARD_EMPLOYER_EPF_RATE);
  return {
    employee: employeeExtra > 0 ? statutory.employee.add(epfEmployee(input.wage, employeeExtra)) : statutory.employee,
    employer: employerExtra > 0 ? statutory.employer.add(epfEmployer(input.wage, employerExtra)) : statutory.employer,
  };
}

/** LHDN category: 2 needs a non-working spouse (spouse relief claimed), 3 covers other married cases. */
function resolvePcbCategory(input: EmployeePayrunInput): PcbCategory {
  if (input.pcbCategory) return input.pcbCategory;
  if (input.maritalCategory === "married") return input.tp1.spouse.gt(0) ? 2 : 3;
  return 1;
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
    superGuarantee: money(
      superGuaranteeWithAnnualCap({
        ordinaryTimeEarnings: ordinaryTimeEarnings.toNumber(),
        rate: superRate,
        yearToDateOrdinaryTimeEarnings: au.yearToDateOrdinaryTimeEarnings,
      }),
    ),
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
  const wageFlags = input.au
    ? australianMinimumWageFlags({
        hourlyRate: input.au.hourlyRate,
        awardHourlyRate: input.au.awardHourlyRate,
        weeklyPay: input.au.weeklyPay,
      })
    : [];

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
    anomalyFlags: [...detectAnomalies({ gross, epfEmployee: money(0), net }), ...wageFlags],
    net,
    requiresResolution: net.lt(0) || wageFlags.length > 0,
    ...australian,
  };
}

export { paydaySuperDueDate };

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
  const citizenship: Citizenship = input.citizenship ?? (input.isForeignWorker ? "foreign" : "citizen");
  const statutoryAge = input.dateOfBirth ? statutoryAgeForMonth(input.dateOfBirth, input.asOf) : 30;
  const dataFlags: string[] = [];
  if (!input.dateOfBirth) dataFlags.push("missing_date_of_birth");
  if (input.citizenship === null) dataFlags.push("missing_citizenship");

  const additionalEpfWage = input.lines.reduce(
    (total, line) => (line.flags.isEpf && isAdditionalRemuneration(line) ? total.add(line.amount) : total),
    money(0),
  );
  const normalEpfWage = epfWageBase.gt(0) ? statutoryBase.sub(additionalEpfWage) : statutoryBase;
  const epfFor = (wage: Money) =>
    epfContribution({
      wage,
      normalWage: normalEpfWage,
      citizenship,
      age: statutoryAge,
      employeeRate: input.epfEmployeeRate,
      employerRate: input.epfEmployerRate,
      voluntaryExtraRate: input.voluntaryEpfExtraRate,
      parts: rules.epfParts,
    });
  const epf = epfFor(statutoryBase);
  const epfEmp = epf.employee;
  const epfEr = epf.employer;
  const epfOnNormal = additionalEpfWage.gt(0) ? epfFor(normalEpfWage).employee : epfEmp;

  const socsoCategory: SocsoCategory =
    input.socsoCategoryOverride ??
    (input.socsoFirstContributionAfter55 || statutoryAge >= 60 ? "cat2" : "cat1");
  const socsoWage = socsoWageBase.gt(0) ? socsoWageBase : statutoryBase;
  const socso = lookupSocsoContribution(socsoWage, socsoCategory, rules);

  const eisCovered = isEisCovered({
    citizenship,
    age: statutoryAge,
    profileEligible: input.eisEligible,
    domesticWorker: input.domesticWorker,
  });
  const eisEmp = eisEmployee(socsoWage, eisCovered, rules);
  const eisEr = eisEmployer(socsoWage, eisCovered, rules);

  const zakatDeduction = input.zakatMonthly.gt(0) ? roundCents(input.zakatMonthly) : money(0);

  const monthlyBikForBase = (input.bikAnnual ?? money(0)).add(input.livingAccommodationAnnual ?? money(0)).div(12);
  const pcbGross = (pcbWageBase.gt(0) ? pcbWageBase : statutoryBase).add(monthlyBikForBase);
  const additionalPcbWage = pcbWageBase.gt(0)
    ? input.lines.reduce(
        (total, line) => (line.flags.isPcb && isAdditionalRemuneration(line) ? total.add(line.amount) : total),
        money(0),
      )
    : money(0);
  const autoPcb = pcbMtdBreakdown({
    frequency: input.frequency,
    periodGross: pcbGross.sub(additionalPcbWage),
    periodEpf: epfOnNormal,
    periodAdditional: additionalPcbWage,
    periodAdditionalEpf: epfEmp.sub(epfOnNormal),
    periodSocso: socso.employee,
    periodEis: eisEmp,
    zakatCurrent: zakatDeduction,
    tp1: input.tp1,
    ytd: input.ytd,
    asOf: input.asOf,
    category: resolvePcbCategory(input),
    resident: input.taxResident ?? true,
    specialScheme: input.pcbSpecialScheme,
    table: rules.pcb?.table,
    individualRelief: rules.pcb?.individualRelief,
  }).total;
  const pcb = input.pcbManualAmount != null ? input.pcbManualAmount : autoPcb;

  const hrdfEmployer = input.hrdfEnabled ? hrdfLevy(hrdfWageBase, input.hrdfRate, citizenship) : money(0);

  const lindungEmployee = isLindungCovered({
    citizenship,
    optedOut: input.lindungOptedOut ?? false,
    asOf: input.asOf,
  })
    ? lindungEmployeeContribution(socsoWage, input.asOf)
    : money(0);
  const lindungEmployer = money(0);

  const baseDeductions = epfEmp
    .add(socso.employee)
    .add(eisEmp)
    .add(lindungEmployee)
    .add(zakatDeduction);
  const net = roundCents(gross.sub(baseDeductions.add(pcb)));
  const eaFlags = employmentActFlags(input, gross);
  const anomalyFlags = [...detectAnomalies({ gross, epfEmployee: epfEmp, net }), ...dataFlags, ...eaFlags];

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
    requiresResolution:
      net.lt(0) || dataFlags.length > 0 || eaFlags.some((flag) => EMPLOYMENT_ACT_BLOCKING.has(flag)),
    ...zeroAustralian(),
  };
}
