import { NextResponse } from "next/server";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import { completeXeroConnection, readOauthState } from "@/lib/integrations/au-payroll/connections";
import { rethrowNavigation } from "@/lib/integrations/au-payroll/navigation";
import { assertOauthState } from "@/lib/integrations/au-payroll/oauth-state";
import { publicSiteUrl, xeroRedirectUri } from "@/lib/integrations/au-payroll/site";
import { showAuAccountingSettings } from "@/lib/integrations/au-payroll/visibility";
import { exchangeXeroAuthorizationCode, XERO_PAYROLL_PROVIDER } from "@/lib/integrations/xero/oauth";
import { loadOrganizationCountry } from "@/lib/payroll/organization-country";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const site = publicSiteUrl();
  try {
    await requireModule("integrations");
    await requireModule("payroll");
    await requireRole("hr_administrator");
    const organizationId = await requireOrganizationId();
    const supabase = await createClient();
    const country = await loadOrganizationCountry(supabase, organizationId);
    if (!showAuAccountingSettings(country)) {
      return new NextResponse("Xero and MYOB payroll connections are for Australian organizations only.", {
        status: 403,
      });
    }

    const saved = await readOauthState(organizationId, XERO_PAYROLL_PROVIDER);
    assertOauthState(saved, url.searchParams.get("state"));
    if (url.searchParams.get("error")) {
      return NextResponse.redirect(new URL("/hr/integrations?accountingError=Xero%20authorization%20was%20denied.", site));
    }
    const code = url.searchParams.get("code");
    if (!code) throw new Error("Xero did not return an authorization code.");

    const tokens = await exchangeXeroAuthorizationCode({ code, redirectUri: xeroRedirectUri() });
    await completeXeroConnection(organizationId, tokens);
    return NextResponse.redirect(new URL("/hr/integrations?accounting=xero", site));
  } catch (error) {
    rethrowNavigation(error);
    const message = error instanceof Error ? error.message : "Xero connection failed.";
    if (message === "OAuth state does not match.") {
      return new NextResponse(message, { status: 400 });
    }
    return NextResponse.redirect(new URL(`/hr/integrations?accountingError=${encodeURIComponent(message)}`, site));
  }
}
