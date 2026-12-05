"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import {
  saveMyobPayrollSettings,
  saveOauthState,
  saveXeroPayrollSettings,
} from "@/lib/integrations/au-payroll/connections";
import { rethrowNavigation } from "@/lib/integrations/au-payroll/navigation";
import { myobRedirectUri, xeroRedirectUri } from "@/lib/integrations/au-payroll/site";
import { showAuAccountingSettings } from "@/lib/integrations/au-payroll/visibility";
import { buildMyobAuthorizeUrl, MYOB_ACCOUNTRIGHT_PROVIDER } from "@/lib/integrations/myob/oauth";
import { buildXeroAuthorizeUrl, XERO_PAYROLL_PROVIDER } from "@/lib/integrations/xero/oauth";
import { getOrganizationDisplay } from "@/lib/organization-display";

export type AuAccountingActionState = {
  error?: string;
  success?: string;
};

async function assertAustralianPayrollAdmin(): Promise<string> {
  await requireModule("integrations");
  await requireModule("payroll");
  await requireRole("hr_administrator");
  const { country } = await getOrganizationDisplay();
  if (!showAuAccountingSettings(country)) {
    throw new Error("Xero and MYOB payroll connections are for Australian organizations only.");
  }
  return requireOrganizationId();
}

export async function saveXeroSettingsAction(
  _prev: AuAccountingActionState,
  formData: FormData,
): Promise<AuAccountingActionState> {
  try {
    await assertAustralianPayrollAdmin();
    await saveXeroPayrollSettings({
      payrollCalendarId: String(formData.get("payrollCalendarId") ?? ""),
      autoSyncOnLock: formData.get("autoSyncOnLock") === "true",
    });
    revalidatePath("/hr/integrations");
    return { success: "Xero Payroll AU settings saved." };
  } catch (error) {
    rethrowNavigation(error);
    return { error: error instanceof Error ? error.message : "Failed to save Xero settings." };
  }
}

export async function saveMyobSettingsAction(
  _prev: AuAccountingActionState,
  formData: FormData,
): Promise<AuAccountingActionState> {
  try {
    await assertAustralianPayrollAdmin();
    await saveMyobPayrollSettings({
      companyFileId: String(formData.get("companyFileId") ?? ""),
      autoSyncOnLock: formData.get("autoSyncOnLock") === "true",
    });
    revalidatePath("/hr/integrations");
    return { success: "MYOB AccountRight settings saved." };
  } catch (error) {
    rethrowNavigation(error);
    return { error: error instanceof Error ? error.message : "Failed to save MYOB settings." };
  }
}

function accountingErrorPath(message: string): string {
  return `/hr/integrations?accountingError=${encodeURIComponent(message)}`;
}

export async function connectXeroAction(): Promise<void> {
  try {
    const organizationId = await assertAustralianPayrollAdmin();
    const clientId = process.env.XERO_CLIENT_ID?.trim() ?? "";
    if (!clientId) redirect(accountingErrorPath("XERO_CLIENT_ID is not configured."));
    const state = randomBytes(16).toString("hex");
    await saveOauthState(organizationId, XERO_PAYROLL_PROVIDER, state);
    redirect(buildXeroAuthorizeUrl({ clientId, redirectUri: xeroRedirectUri(), state }));
  } catch (error) {
    rethrowNavigation(error);
    redirect(accountingErrorPath(error instanceof Error ? error.message : "Could not connect to Xero."));
  }
}

export async function connectMyobAction(): Promise<void> {
  try {
    const organizationId = await assertAustralianPayrollAdmin();
    const clientId = process.env.MYOB_CLIENT_ID?.trim() ?? "";
    if (!clientId) redirect(accountingErrorPath("MYOB_CLIENT_ID is not configured."));
    const state = randomBytes(16).toString("hex");
    await saveOauthState(organizationId, MYOB_ACCOUNTRIGHT_PROVIDER, state);
    redirect(buildMyobAuthorizeUrl({ clientId, redirectUri: myobRedirectUri(), state }));
  } catch (error) {
    rethrowNavigation(error);
    redirect(accountingErrorPath(error instanceof Error ? error.message : "Could not connect to MYOB."));
  }
}
