export type StpPayee = {
  employeeNumber: string;
  taxFileNumber: string;
  employmentBasis: "full_time" | "part_time" | "casual";
  taxFreeThreshold: boolean;
  studyLoan: boolean;
  /** ATO Schedule 1 scale; `standard` is scale 1 or 2 from the tax-free threshold claim. */
  paygScale: string;
  ordinaryTimeEarnings: number;
  overtime: number;
  allowances: number;
  paidLeave: number;
  gross: number;
  paygWithholding: number;
  superGuarantee: number;
  superFundName: string;
  superUsi: string;
  superMemberNumber: string;
  bsb: string;
  bankAccountNumber: string;
  incomeType: "SAW" | "WHM";
  cessationDate?: string | null;
  cessationReason?: string | null;
  paidLeaveAnnual: number;
  paidLeaveOther: number;
  salarySacrifice: number;
  lumpSum: number;
};

export type StpPayEvent = {
  kind: "pay_event";
  payerAbn: string;
  periodStart: string;
  periodEnd: string;
  payees: StpPayee[];
};

const PAID_LEAVE_NAMES = new Set(["Annual leave", "Personal leave", "Paid leave"]);
/** STP paid leave type O: leave taken and the standard annual leave loading. */
const PAID_LEAVE_CODES = new Set(["annual_leave", "paid_leave", "leave_loading"]);

/** Overtime, allowances, and paid leave from stored earning lines. Ordinary work stays in ordinary time. */
export function stpEarningBuckets(
  lines: Array<{ code: string; name: string; amount: number }>,
): {
  overtime: number;
  allowances: number;
  paidLeave: number;
  paidLeaveAnnual: number;
  paidLeaveOther: number;
  salarySacrifice: number;
  lumpSum: number;
} {
  let overtime = 0;
  let allowances = 0;
  let paidLeave = 0;
  let paidLeaveAnnual = 0;
  let paidLeaveOther = 0;
  let salarySacrifice = 0;
  let lumpSum = 0;
  for (const line of lines) {
    if (line.code === "overtime") overtime += line.amount;
    else if (line.code === "allowance") allowances += line.amount;
    else if (line.code === "salary_sacrifice" || line.code === "DED_SALARY_SACRIFICE") {
      salarySacrifice += Math.abs(line.amount);
    } else if (line.code === "lump_sum" || line.code.startsWith("LUMP_")) lumpSum += line.amount;
    else if (
      line.code === "annual_leave" ||
      line.code === "leave_loading" ||
      (line.code === "ordinary" && line.name === "Annual leave")
    ) {
      paidLeaveAnnual += line.amount;
      paidLeave += line.amount;
    } else if (PAID_LEAVE_CODES.has(line.code) || (line.code === "ordinary" && PAID_LEAVE_NAMES.has(line.name))) {
      paidLeaveOther += line.amount;
      paidLeave += line.amount;
    }
  }
  const cents = (value: number) => Math.round(value * 100) / 100;
  return {
    overtime: cents(overtime),
    allowances: cents(allowances),
    paidLeave: cents(paidLeave),
    paidLeaveAnnual: cents(paidLeaveAnnual),
    paidLeaveOther: cents(paidLeaveOther),
    salarySacrifice: cents(salarySacrifice),
    lumpSum: cents(lumpSum),
  };
}

export function buildStpPayEvent(input: {
  payerAbn: string;
  periodStart: string;
  periodEnd: string;
  payees: StpPayee[];
}): StpPayEvent {
  if (!/^\d{11}$/.test(input.payerAbn)) throw new Error("Payer ABN must be 11 digits.");
  for (const payee of input.payees) {
    if (!/^\d{8}$/.test(payee.taxFileNumber) && !/^\d{9}$/.test(payee.taxFileNumber)) {
      throw new Error(`Tax file number for ${payee.employeeNumber} must be 8 or 9 digits.`);
    }
  }
  return {
    kind: "pay_event",
    payerAbn: input.payerAbn,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    payees: input.payees,
  };
}

/** Hirix pay-event JSON. This is not an SBR XBRL document and is not lodged to the ATO. */
export function serializeStpPayEvent(event: StpPayEvent): string {
  return JSON.stringify(event);
}
