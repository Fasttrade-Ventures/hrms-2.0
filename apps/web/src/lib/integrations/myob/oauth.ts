export const MYOB_ACCOUNTRIGHT_PROVIDER = "myob_accountright" as const;

export function buildMyobAuthorizeUrl(input: { clientId: string; redirectUri: string; state: string }): string {
  const query = [
    `client_id=${encodeURIComponent(input.clientId)}`,
    `redirect_uri=${encodeURIComponent(input.redirectUri)}`,
    "response_type=code",
    "scope=CompanyFile",
    `state=${encodeURIComponent(input.state)}`,
  ].join("&");
  return `https://secure.myob.com/oauth2/account/authorize?${query}`;
}

/**
 * Exchanges an AccountRight authorization code.
 * A company-file password is never sent or stored.
 */
export async function exchangeMyobAuthorizationCode(input: {
  code: string;
  redirectUri: string;
}): Promise<{ accessToken: string; refreshToken: string }> {
  const clientId = process.env.MYOB_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.MYOB_CLIENT_SECRET?.trim() ?? "";
  if (!clientId || !clientSecret) throw new Error("MYOB_CLIENT_ID is not configured.");

  const tokenResponse = await fetch("https://secure.myob.com/oauth2/v1/authorize", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "authorization_code",
      code: input.code,
      redirect_uri: input.redirectUri,
      scope: "CompanyFile",
    }),
  });
  if (!tokenResponse.ok) throw new Error("MYOB token exchange failed.");

  const token = (await tokenResponse.json()) as { access_token?: string; refresh_token?: string };
  if (!token.access_token || !token.refresh_token) throw new Error("MYOB token exchange failed.");
  return { accessToken: token.access_token, refreshToken: token.refresh_token };
}
