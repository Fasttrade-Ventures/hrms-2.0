export function publicSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

export function xeroRedirectUri(): string {
  return `${publicSiteUrl()}/api/hr/integrations/xero/callback`;
}

export function myobRedirectUri(): string {
  return `${publicSiteUrl()}/api/hr/integrations/myob/callback`;
}
