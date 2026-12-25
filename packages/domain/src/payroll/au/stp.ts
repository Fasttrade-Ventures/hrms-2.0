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
): { overtime: number; allowances: number; paidLeave: number } {
  let overtime = 0;
  let allowances = 0;
  let paidLeave = 0;
  for (const line of lines) {
    if (line.code === "overtime") overtime += line.amount;
    else if (line.code === "allowance") allowances += line.amount;
    else if (PAID_LEAVE_CODES.has(line.code)) paidLeave += line.amount;
    else if (line.code === "ordinary" && PAID_LEAVE_NAMES.has(line.name)) paidLeave += line.amount;
  }
  const cents = (value: number) => Math.round(value * 100) / 100;
  return { overtime: cents(overtime), allowances: cents(allowances), paidLeave: cents(paidLeave) };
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
