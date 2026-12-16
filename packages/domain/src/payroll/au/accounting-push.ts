/**
 * Maps an Australian pay run onto Xero Payroll AU and MYOB AccountRight payloads.
 * The hours CSV stays available when neither connection is on.
 */

export type AccountingEarningLine = {
  externalEmployeeId: string;
  earningCode: string;
  hours: number | null;
  rate: number | null;
  amount: number;
};

export type AccountingPayPush = {
  provider: "xero_payroll_au" | "myob_accountright";
  periodStart: string;
  periodEnd: string;
  payrollCalendarId: string | null;
  lines: AccountingEarningLine[];
};

export const PAYG_EARNING_CODE = "PAYG";
export const SUPER_EARNING_CODE = "SUPER";

export type AccountingPayItem = {
  externalEmployeeId: string;
  earnings: Array<{ code: string; hours: number | null; rate: number | null; amount: number }>;
  paygWithholding: number;
  superGuarantee: number;
};

/** Earnings plus PAYG and super. Zero amounts are left out. */
export function accountingLinesFromPayItems(items: AccountingPayItem[]): AccountingEarningLine[] {
  const lines: AccountingEarningLine[] = [];
  for (const item of items) {
    for (const earning of item.earnings) {
      if (earning.amount === 0) continue;
      lines.push({
        externalEmployeeId: item.externalEmployeeId,
        earningCode: earning.code,
        hours: earning.hours,
        rate: earning.rate,
        amount: earning.amount,
      });
    }
    if (item.paygWithholding !== 0) {
      lines.push({
        externalEmployeeId: item.externalEmployeeId,
        earningCode: PAYG_EARNING_CODE,
        hours: null,
        rate: null,
        amount: item.paygWithholding,
      });
    }
    if (item.superGuarantee !== 0) {
      lines.push({
        externalEmployeeId: item.externalEmployeeId,
        earningCode: SUPER_EARNING_CODE,
        hours: null,
        rate: null,
        amount: item.superGuarantee,
      });
    }
  }
  return lines;
}

export function xeroDate(isoDate: string): string {
  return `/Date(${Date.parse(`${isoDate}T00:00:00.000Z`)})/`;
}

export function toXeroPayRunBody(push: AccountingPayPush): {
  PayRuns: Array<{ PayrollCalendarID: string; PayRunPeriodStartDate: string; PayRunPeriodEndDate: string }>;
} {
  if (!push.payrollCalendarId) {
    throw new Error("Xero payroll calendar is required.");
  }
  return {
    PayRuns: [
      {
        PayrollCalendarID: push.payrollCalendarId,
        PayRunPeriodStartDate: xeroDate(push.periodStart),
        PayRunPeriodEndDate: xeroDate(push.periodEnd),
      },
    ],
  };
}

export function toXeroEarningsLines(lines: AccountingEarningLine[]): Array<{
  EarningsRateID: string;
  NumberOfUnits: number;
  RatePerUnit: number;
}> {
  return lines.map((line) => ({
    EarningsRateID: line.earningCode,
    NumberOfUnits: line.hours ?? 1,
    RatePerUnit: line.hours == null ? line.amount : (line.rate ?? 0),
  }));
}

export function toMyobTimesheetLines(push: AccountingPayPush): Array<{
  Employee: { UID: string };
  StartDate: string;
  EndDate: string;
  Lines: Array<{ PayrollCategory: { UID: string }; Hours: number; Amount: number }>;
}> {
  const grouped = new Map<string, AccountingEarningLine[]>();
  for (const line of push.lines) {
    const existing = grouped.get(line.externalEmployeeId);
    if (existing) existing.push(line);
    else grouped.set(line.externalEmployeeId, [line]);
  }

  return [...grouped.entries()].map(([employeeId, lines]) => ({
    Employee: { UID: employeeId },
    StartDate: push.periodStart,
    EndDate: push.periodEnd,
    Lines: lines.map((line) => ({
      PayrollCategory: { UID: line.earningCode },
      Hours: line.hours ?? 0,
      Amount: line.amount,
    })),
  }));
}
