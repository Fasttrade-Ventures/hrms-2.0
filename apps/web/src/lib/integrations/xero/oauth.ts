export const XERO_PAYROLL_PROVIDER = "xero_payroll_au" as const;

const XERO_SCOPES = "offline_access payroll.employees payroll.payruns payroll.payslip payroll.settings";

export function buildXeroAuthorizeUrl(input: { clientId: string; redirectUri: string; state: string }): string {
  const query = [
    "response_type=code",
    `client_id=${encodeURIComponent(input.clientId)}`,
    `redirect_uri=${encodeURIComponent(input.redirectUri)}`,
    `scope=${encodeURIComponent(XERO_SCOPES)}`,
    `state=${encodeURIComponent(input.state)}`,
  ].join("&");
  return `https://login.xero.com/identity/connect/authorize?${query}`;
}

export async function exchangeXeroAuthorizationCode(input: {
  code: string;
  redirectUri: string;
}): Promise<{ accessToken: string; refreshToken: string; tenantId: string }> {
  const clientId = process.env.XERO_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.XERO_CLIENT_SECRET?.trim() ?? "";
  if (!clientId || !clientSecret) throw new Error("XERO_CLIENT_ID is not configured.");

  const tokenResponse = await fetch("https://identity.xero.com/connect/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: input.code,
      redirect_uri: input.redirectUri,
    }),
  });
  if (!tokenResponse.ok) throw new Error("Xero token exchange failed.");

  const token = (await tokenResponse.json()) as { access_token?: string; refresh_token?: string };
  if (!token.access_token || !token.refresh_token) throw new Error("Xero token exchange failed.");

  const connectionsResponse = await fetch("https://api.xero.com/connections", {
    headers: {
      Authorization: `Bearer ${token.access_token}`,
      Accept: "application/json",
    },
  });
  if (!connectionsResponse.ok) throw new Error("Xero did not return a tenant.");
  const connections = (await connectionsResponse.json()) as Array<{ tenantId?: string }>;
  const tenantId = connections.find((connection) => connection.tenantId)?.tenantId;
  if (!tenantId) throw new Error("Xero did not return a tenant.");

  return {
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    tenantId,
  };
}
