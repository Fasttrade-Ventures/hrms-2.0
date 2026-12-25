import { money, type Money } from "../money";
import {
  eaCoveredForTerminationBenefit,
  eaNoticePeriodWeeks,
  eaTerminationBenefit,
} from "./employment-act-rules";
import type { ComponentFlags, PayrunLine } from "./payrun-pipeline";

/**
 * Statutory treatment of Malaysian final-pay components, from official sources:
 *
 * EPF wages include salary and payment for unutilised annual leave; they exclude
 * payment in lieu of notice, retrenchment benefits and termination benefits.
 * https://www.kwsp.gov.my/en/employer/responsibilities/mandatory-contribution
 *
 * SOCSO/PERKESO wages include salary and payments for leave; they exclude
 * gratuity or payments for dismissal or retrenchments.
 * https://www.perkeso.gov.my/images/dokumen/risalah/2025-BOOKLET_PERKESO_BI.pdf
 *
 * EIS wages include leave and overtime; they exclude gratuity on discharge or retirement.
 * https://perkeso.gov.my/images/imej/akta_dan_peraturan/EMPLOYMENT_INSURANCE_SYSTEM_ACT_2017_Act_800.pdf
 *
 * LHDN: unused leave is employment income. Compensation for loss of employment
 * (including salary in lieu of notice and retrenchment payments) is additional
 * remuneration, with RM10,000 exempt for each completed year of service after 1 July 2008.
 * https://www.hasil.gov.my/wp-content/uploads/spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf
 * https://www.hasil.gov.my/wp-content/uploads/PR1_2012.pdf
 * https://www.hasil.gov.my/en/syarikat/pengecualian-cukai/
 */

export const LEAVE_ENCASHMENT_FLAGS: ComponentFlags = {
  isEpf: true,
  isSocso: true,
  isEis: true,
  isPcb: true,
  isHrdf: false,
};

/** Payment in lieu of notice: not EPF wages; still remuneration for SOCSO/EIS; PCB as compensation. */
export const NOTICE_IN_LIEU_FLAGS: ComponentFlags = {
  isEpf: false,
  isSocso: true,
  isEis: true,
  isPcb: true,
  isHrdf: false,
};

/** Termination / lay-off benefit: not EPF, SOCSO or EIS wages; PCB as compensation. */
export const TERMINATION_BENEFIT_FLAGS: ComponentFlags = {
  isEpf: false,
  isSocso: false,
  isEis: false,
  isPcb: true,
  isHrdf: false,
};

/** Exempt slice of compensation for loss of employment: paid, but not PCB wages. */
export const COMPENSATION_EXEMPT_FLAGS: ComponentFlags = {
  isEpf: false,
  isSocso: false,
  isEis: false,
  isPcb: false,
  isHrdf: false,
};

export const LHDN_COMPENSATION_EXEMPTION_PER_YEAR = 10_000;

export type TerminationKind =
  | "resignation"
  | "employer_termination"
  | "layoff"
  | "retirement"
  | "contract_end"
  | "misconduct";

export type NoticeMode = "served" | "in_lieu" | "none";

export type MyTerminationPayInput = {
  joinDate: string;
  lastWorkingDate: string;
  monthlyBasic: Money;
  payBasis?: string;
  dailyRate?: Money | null;
  hourlyRate?: Money | null;
  unusedLeaveDays: number;
  terminationKind: TerminationKind | null;
  noticeMode: NoticeMode | null;
  includeTerminationBenefit: boolean;
  firstScheduleManualWorker?: boolean;
};

export type MyTerminationPayPreview = {
  unusedLeavePay: Money;
  noticePay: Money;
  noticeWeeks: number;
  terminationBenefit: Money;
  compensationGross: Money;
  compensationExempt: Money;
  compensationTaxable: Money;
  inEmploymentActScope: boolean;
  lines: PayrunLine[];
};

function completedYearsOfService(joinDate: string, lastWorkingDate: string): number {
  const [sy, sm, sd] = joinDate.slice(0, 10).split("-").map(Number) as [number, number, number];
  const [ey, em, ed] = lastWorkingDate.slice(0, 10).split("-").map(Number) as [number, number, number];
  let years = ey - sy;
  if (em < sm || (em === sm && ed < sd)) years -= 1;
  return Math.max(0, years);
}

function ordinaryRate(input: MyTerminationPayInput): Money {
  if (input.payBasis === "daily" && input.dailyRate) return input.dailyRate.toDecimalPlaces(2);
  if (input.payBasis === "hourly" && input.hourlyRate) return input.hourlyRate.mul(8).toDecimalPlaces(2);
  return input.monthlyBasic.div(26).toDecimalPlaces(2);
}

function employerEnded(kind: TerminationKind | null): boolean {
  return kind === "employer_termination" || kind === "layoff";
}

/**
 * Builds the extra earning lines for a Malaysian final payrun. Salary to the last
 * working day is already produced by s.18A proration of BASIC.
 */
export function buildMyTerminationPay(input: MyTerminationPayInput): MyTerminationPayPreview {
  const orp = ordinaryRate(input);
  const unusedLeavePay =
    input.unusedLeaveDays > 0 ? orp.mul(input.unusedLeaveDays).toDecimalPlaces(2) : money(0);

  const benefit = eaTerminationBenefit({
    joinDate: input.joinDate,
    terminationDate: input.lastWorkingDate,
    monthlyBasic: input.monthlyBasic,
    payBasis: input.payBasis,
    dailyRate: input.dailyRate,
    hourlyRate: input.hourlyRate,
    firstScheduleManualWorker: input.firstScheduleManualWorker,
  });
  const inEmploymentActScope = eaCoveredForTerminationBenefit({
    monthlyBasic: input.monthlyBasic.toNumber(),
    firstScheduleManualWorker: input.firstScheduleManualWorker,
  });

  const payBenefit =
    input.includeTerminationBenefit && employerEnded(input.terminationKind) && benefit.eligible;
  const terminationBenefit = payBenefit ? benefit.amount : money(0);

  const years = completedYearsOfService(input.joinDate, input.lastWorkingDate);
  const noticeWeeks = eaNoticePeriodWeeks(years);
  const weeklyWage = input.monthlyBasic.mul(12).div(52);
  const noticePay =
    input.noticeMode === "in_lieu" ? weeklyWage.mul(noticeWeeks).toDecimalPlaces(2) : money(0);

  const compensationGross = terminationBenefit.add(noticePay);
  const exemptionCap = money(years * LHDN_COMPENSATION_EXEMPTION_PER_YEAR);
  const compensationExempt = compensationGross.lt(exemptionCap) ? compensationGross : exemptionCap;
  const compensationTaxable = compensationGross.sub(compensationExempt);

  const lines: PayrunLine[] = [];
  if (unusedLeavePay.gt(0)) {
    lines.push({ code: "LEAVE_ENCASHMENT", amount: unusedLeavePay, flags: LEAVE_ENCASHMENT_FLAGS });
  }

  let remainingExempt = compensationExempt;
  const allocate = (code: string, amount: Money, flags: ComponentFlags) => {
    if (amount.lte(0)) return;
    const exempt = amount.lt(remainingExempt) ? amount : remainingExempt;
    remainingExempt = remainingExempt.sub(exempt);
    const taxable = amount.sub(exempt);
    if (taxable.gt(0)) lines.push({ code, amount: taxable, flags });
    if (exempt.gt(0)) {
      lines.push({
        code: "COMPENSATION_EXEMPT",
        amount: exempt,
        flags: COMPENSATION_EXEMPT_FLAGS,
      });
    }
  };

  allocate("NOTICE_IN_LIEU", noticePay, NOTICE_IN_LIEU_FLAGS);
  allocate("TERMINATION_BENEFIT", terminationBenefit, TERMINATION_BENEFIT_FLAGS);

  return {
    unusedLeavePay,
    noticePay,
    noticeWeeks,
    terminationBenefit,
    compensationGross,
    compensationExempt,
    compensationTaxable,
    inEmploymentActScope,
    lines,
  };
}
