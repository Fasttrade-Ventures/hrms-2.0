import { describe, expect, it, vi } from "vitest";

import { accountingPushSyncUpdate } from "@/lib/integrations/au-payroll/outcome";
import { assertOauthState } from "@/lib/integrations/au-payroll/oauth-state";
import { pushAuPayRun } from "@/lib/integrations/au-payroll/push";
import { showAuAccountingSettings } from "@/lib/integrations/au-payroll/visibility";
import { buildMyobAuthorizeUrl } from "@/lib/integrations/myob/oauth";
import { buildXeroAuthorizeUrl } from "@/lib/integrations/xero/oauth";

describe("AU payroll OAuth urls", () => {
  it("asks Xero for payroll scopes and MYOB for a company file", () => {
    const xero = buildXeroAuthorizeUrl({
      clientId: "xid",
      redirectUri: "https://app.example/api/hr/integrations/xero/callback",
      state: "state1",
    });
    expect(xero).toContain("https://login.xero.com/identity/connect/authorize");
    expect(xero).toContain("payroll.payruns");
    expect(xero).toContain("state=state1");

    const myob = buildMyobAuthorizeUrl({
      clientId: "mid",
      redirectUri: "https://app.example/api/hr/integrations/myob/callback",
      state: "state2",
    });
    expect(myob).toContain("https://secure.myob.com/oauth2/account/authorize");
    expect(myob).toContain("scope=CompanyFile");
  });

  it("rejects a mismatched OAuth state", () => {
    expect(() => assertOauthState("saved-state", "other-state")).toThrow("OAuth state does not match.");
    expect(() => assertOauthState("saved-state", "saved-state")).not.toThrow();
  });

  it("shows Xero and MYOB settings to Australian organisations only", () => {
    expect(showAuAccountingSettings("AU")).toBe(true);
    expect(showAuAccountingSettings("MY")).toBe(false);
  });
});

describe("pushAuPayRun", () => {
  it("posts a Xero pay run and returns the PayRunID", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ PayRuns: [{ PayRunID: "pr-1" }] }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const externalId = await pushAuPayRun({
      provider: "xero_payroll_au",
      periodStart: "2026-12-07",
      periodEnd: "2026-12-13",
      payrollCalendarId: "cal-1",
      lines: [{ externalEmployeeId: "emp-1", earningCode: "ordinary", hours: 8, rate: 30, amount: 240 }],
    }, { accessToken: "token", tenantId: "tenant-1", companyFileId: null, apiKey: null });
    expect(externalId).toEqual({ externalId: "pr-1" });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://api.xero.com/payroll.xro/1.0/PayRuns");
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer token");
    expect(headers["Xero-tenant-id"]).toBe("tenant-1");
    expect(JSON.parse(String(init.body)).PayRuns[0].PayrollCalendarID).toBe("cal-1");
    vi.unstubAllGlobals();
  });

  it("posts a MYOB timesheet and returns the UID", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ UID: "ts-1" }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const externalId = await pushAuPayRun({
      provider: "myob_accountright",
      periodStart: "2026-12-07",
      periodEnd: "2026-12-13",
      payrollCalendarId: null,
      lines: [
        { externalEmployeeId: "emp-1", earningCode: "ordinary", hours: 8, rate: 30, amount: 240 },
        { externalEmployeeId: "emp-1", earningCode: "PAYG", hours: null, rate: null, amount: 40 },
      ],
    }, { accessToken: "token", tenantId: null, companyFileId: "file-1", apiKey: "myob-key" });
    expect(externalId).toEqual({ externalId: "ts-1" });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://api.myob.com/accountright/file-1/Payroll/Timesheet");
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer token");
    expect(headers["x-myobapi-key"]).toBe("myob-key");
    expect(JSON.parse(String(init.body))).toMatchObject({
      Employee: { UID: "emp-1" },
      Lines: [
        { PayrollCategory: { UID: "ordinary" }, Hours: 8, Amount: 240 },
        { PayrollCategory: { UID: "PAYG" }, Hours: 0, Amount: 40 },
      ],
    });
    vi.unstubAllGlobals();
  });

  it("throws the response text when the push is rejected", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      text: async () => "calendar missing",
    }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(pushAuPayRun({
      provider: "xero_payroll_au",
      periodStart: "2026-12-07",
      periodEnd: "2026-12-13",
      payrollCalendarId: "cal-1",
      lines: [],
    }, { accessToken: "token", tenantId: "tenant-1", companyFileId: null, apiKey: null })).rejects.toThrow("calendar missing");
    vi.unstubAllGlobals();
  });

  it("records a failed push without unlocking the pay run", () => {
    expect(accountingPushSyncUpdate({ ok: false, responseText: "calendar missing" })).toEqual({
      status: "failed",
      external_journal_id: null,
      last_error: "calendar missing",
      leavePayrunLocked: true,
    });
  });
});
