import { NextResponse } from "next/server";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import { completeMyobConnection, readOauthState } from "@/lib/integrations/au-payroll/connections";
import { rethrowNavigation } from "@/lib/integrations/au-payroll/navigation";
import { assertOauthState } from "@/lib/integrations/au-payroll/oauth-state";
import { myobRedirectUri, publicSiteUrl } from "@/lib/integrations/au-payroll/site";
import { showAuAccountingSettings } from "@/lib/integrations/au-payroll/visibility";
import { exchangeMyobAuthorizationCode, MYOB_ACCOUNTRIGHT_PROVIDER } from "@/lib/integrations/myob/oauth";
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

    const saved = await readOauthState(organizationId, MYOB_ACCOUNTRIGHT_PROVIDER);
    assertOauthState(saved, url.searchParams.get("state"));
    if (url.searchParams.get("error")) {
      return NextResponse.redirect(new URL("/hr/integrations?accountingError=MYOB%20authorization%20was%20denied.", site));
    }
    const code = url.searchParams.get("code");
    if (!code) throw new Error("MYOB did not return an authorization code.");

    const tokens = await exchangeMyobAuthorizationCode({ code, redirectUri: myobRedirectUri() });
    await completeMyobConnection(organizationId, tokens);
    return NextResponse.redirect(new URL("/hr/integrations?accounting=myob", site));
  } catch (error) {
    rethrowNavigation(error);
    const message = error instanceof Error ? error.message : "MYOB connection failed.";
    if (message === "OAuth state does not match.") {
      return new NextResponse(message, { status: 400 });
    }
    return NextResponse.redirect(new URL(`/hr/integrations?accountingError=${encodeURIComponent(message)}`, site));
  }
}
