import {
  PAYG_EARNING_CODE,
  SUPER_EARNING_CODE,
  toMyobTimesheetLines,
  toXeroEarningsLines,
  toXeroPayRunBody,
  type AccountingEarningLine,
  type AccountingPayPush,
} from "@hrms/domain";

export type AuPayrollConnection = {
  accessToken: string;
  tenantId: string | null;
  companyFileId: string | null;
  apiKey: string | null;
};

type FetchResponse = {
  ok: boolean;
  status?: number;
  json: () => Promise<unknown>;
  text?: () => Promise<string>;
};

type XeroPayslipRef = { PayslipID?: string; EmployeeID?: string };

type XeroPayRunResponse = {
  PayRuns?: Array<{ PayRunID?: string; Payslips?: XeroPayslipRef[] }>;
};

async function errorText(response: FetchResponse, fallback: string): Promise<string> {
  if (!response.text) return fallback;
  const text = (await response.text()).trim();
  return text || fallback;
}

function xeroHeaders(connection: AuPayrollConnection): Record<string, string> {
  return {
    Authorization: `Bearer ${connection.accessToken}`,
    "Xero-tenant-id": connection.tenantId ?? "",
    Accept: "application/json",
    "Content-Type": "application/json",
  };
}

function payslipBody(lines: AccountingEarningLine[]): Record<string, unknown> | null {
  const earnings = lines.filter(
    (line) => line.earningCode !== PAYG_EARNING_CODE && line.earningCode !== SUPER_EARNING_CODE,
  );
  const tax = lines
    .filter((line) => line.earningCode === PAYG_EARNING_CODE)
    .reduce((sum, line) => sum + line.amount, 0);
  const superAmount = lines
    .filter((line) => line.earningCode === SUPER_EARNING_CODE)
    .reduce((sum, line) => sum + line.amount, 0);
  const body: Record<string, unknown> = {};
  if (earnings.length > 0) body.EarningsLines = toXeroEarningsLines(earnings);
  if (tax !== 0) body.Tax = tax;
  if (superAmount !== 0) {
    body.SuperannuationLines = [{ Amount: superAmount, ContributionType: "SGC" }];
  }
  return Object.keys(body).length > 0 ? body : null;
}

async function attachXeroLines(
  payslips: XeroPayslipRef[] | undefined,
  lines: AccountingEarningLine[],
  connection: AuPayrollConnection,
): Promise<void> {
  if (!payslips?.length || lines.length === 0) return;
  for (const payslip of payslips) {
    if (!payslip.PayslipID || !payslip.EmployeeID) continue;
    const employeeLines = lines.filter((line) => line.externalEmployeeId === payslip.EmployeeID);
    const body = payslipBody(employeeLines);
    if (!body) continue;
    const response = (await fetch(`https://api.xero.com/payroll.xro/1.0/Payslip/${payslip.PayslipID}`, {
      method: "POST",
      headers: xeroHeaders(connection),
      body: JSON.stringify([{ ...body, PayslipID: payslip.PayslipID, EmployeeID: payslip.EmployeeID }]),
    })) as FetchResponse;
    if (!response.ok) {
      throw new Error(await errorText(response, "Xero earnings push failed."));
    }
  }
}

async function pushXero(push: AccountingPayPush, connection: AuPayrollConnection): Promise<{ externalId: string }> {
  if (!connection.tenantId) throw new Error("Xero tenant is required.");
  const response = (await fetch("https://api.xero.com/payroll.xro/1.0/PayRuns", {
    method: "POST",
    headers: xeroHeaders(connection),
    body: JSON.stringify(toXeroPayRunBody(push)),
  })) as FetchResponse;
  if (!response.ok) throw new Error(await errorText(response, "Xero pay run push failed."));

  const created = (await response.json()) as XeroPayRunResponse;
  const payRun = created.PayRuns?.[0];
  const payRunId = payRun?.PayRunID;
  if (!payRunId) throw new Error("Xero did not return a PayRunID.");

  let payslips = payRun?.Payslips;
  if ((!payslips || payslips.length === 0) && push.lines.length > 0) {
    const detail = (await fetch(`https://api.xero.com/payroll.xro/1.0/PayRuns/${payRunId}`, {
      headers: xeroHeaders(connection),
    })) as FetchResponse;
    if (!detail.ok) throw new Error(await errorText(detail, "Xero pay run lookup failed."));
    const json = (await detail.json()) as XeroPayRunResponse;
    payslips = json.PayRuns?.[0]?.Payslips;
  }
  await attachXeroLines(payslips, push.lines, connection);
  return { externalId: String(payRunId) };
}

async function pushMyob(push: AccountingPayPush, connection: AuPayrollConnection): Promise<{ externalId: string }> {
  if (!connection.companyFileId) throw new Error("MYOB company file is required.");
  if (!connection.apiKey) throw new Error("MYOB API key is required.");
  const timesheets = toMyobTimesheetLines(push);
  if (timesheets.length === 0) throw new Error("Pay run has no earnings to push.");

  const uids: string[] = [];
  for (const timesheet of timesheets) {
    const response = (await fetch(
      `https://api.myob.com/accountright/${encodeURIComponent(connection.companyFileId)}/Payroll/Timesheet`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${connection.accessToken}`,
          "x-myobapi-key": connection.apiKey,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(timesheet),
      },
    )) as FetchResponse;
    if (!response.ok) throw new Error(await errorText(response, "MYOB timesheet push failed."));
    const json = (await response.json()) as { UID?: string };
    if (!json.UID) throw new Error("MYOB did not return a UID.");
    uids.push(String(json.UID));
  }
  return { externalId: uids.join(",") };
}

/** Posts the mapped pay run. The caller records a failure without unlocking the pay run. */
export async function pushAuPayRun(
  push: AccountingPayPush,
  connection: AuPayrollConnection,
): Promise<{ externalId: string }> {
  if (push.provider === "xero_payroll_au") return pushXero(push, connection);
  return pushMyob(push, connection);
}
