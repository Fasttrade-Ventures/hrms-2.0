import { requireOrganizationId } from "@/lib/auth/organization-context";
import { createAdminClient } from "@/lib/supabase/admin";

import { MYOB_ACCOUNTRIGHT_PROVIDER } from "@/lib/integrations/myob/oauth";
import { XERO_PAYROLL_PROVIDER } from "@/lib/integrations/xero/oauth";

export const AU_ACCOUNTING_PROVIDERS = [XERO_PAYROLL_PROVIDER, MYOB_ACCOUNTRIGHT_PROVIDER] as const;

export type AuAccountingProvider = (typeof AU_ACCOUNTING_PROVIDERS)[number];

type ConnectionConfig = Record<string, unknown>;

type ConnectionRow = {
  id: string;
  status: string;
  config: ConnectionConfig;
};

export type XeroSettingsView = {
  connected: boolean;
  payrollCalendarId: string;
  autoSyncOnLock: boolean;
};

export type MyobSettingsView = {
  connected: boolean;
  companyFileId: string;
  autoSyncOnLock: boolean;
};

export type AuAutoSyncConnection = {
  provider: AuAccountingProvider;
  accessToken: string;
  tenantId: string | null;
  companyFileId: string | null;
  apiKey: string | null;
  payrollCalendarId: string | null;
};

function configOf(value: unknown): ConnectionConfig {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as ConnectionConfig) : {};
}

function textField(config: ConnectionConfig, key: string): string {
  const value = config[key];
  return typeof value === "string" ? value.trim() : "";
}

async function findConnection(organizationId: string, provider: AuAccountingProvider): Promise<ConnectionRow | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("integration_connections")
    .select("id, status, config")
    .eq("organization_id", organizationId)
    .eq("provider", provider)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { id: data.id, status: data.status, config: configOf(data.config) };
}

async function writeConnection(
  existing: ConnectionRow | null,
  organizationId: string,
  provider: AuAccountingProvider,
  status: string,
  config: ConnectionConfig,
): Promise<void> {
  const admin = createAdminClient();
  const payload = { organization_id: organizationId, provider, status, config };
  if (existing) {
    const { error } = await admin.from("integration_connections").update(payload).eq("id", existing.id);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await admin.from("integration_connections").insert(payload);
  if (error) throw new Error(error.message);
}

export async function readOauthState(organizationId: string, provider: AuAccountingProvider): Promise<string | null> {
  const existing = await findConnection(organizationId, provider);
  const state = existing ? textField(existing.config, "oauthState") : "";
  return state || null;
}

export async function saveOauthState(
  organizationId: string,
  provider: AuAccountingProvider,
  state: string,
): Promise<void> {
  const existing = await findConnection(organizationId, provider);
  await writeConnection(existing, organizationId, provider, existing?.status ?? "inactive", {
    ...(existing?.config ?? {}),
    oauthState: state,
  });
}

export async function completeXeroConnection(
  organizationId: string,
  tokens: { accessToken: string; refreshToken: string; tenantId: string },
): Promise<void> {
  const existing = await findConnection(organizationId, XERO_PAYROLL_PROVIDER);
  const previous = { ...(existing?.config ?? {}) };
  delete previous.oauthState;
  await writeConnection(existing, organizationId, XERO_PAYROLL_PROVIDER, "active", {
    ...previous,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    tenantId: tokens.tenantId,
    enabled: true,
  });
}

export async function completeMyobConnection(
  organizationId: string,
  tokens: { accessToken: string; refreshToken: string },
): Promise<void> {
  const apiKey = process.env.MYOB_API_KEY?.trim() ?? "";
  if (!apiKey) throw new Error("MYOB_API_KEY is not configured.");
  const existing = await findConnection(organizationId, MYOB_ACCOUNTRIGHT_PROVIDER);
  const previous = { ...(existing?.config ?? {}) };
  delete previous.oauthState;
  await writeConnection(existing, organizationId, MYOB_ACCOUNTRIGHT_PROVIDER, "active", {
    ...previous,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    apiKey,
    enabled: true,
  });
}

export async function saveXeroPayrollSettings(input: {
  payrollCalendarId: string;
  autoSyncOnLock: boolean;
}): Promise<void> {
  const organizationId = await requireOrganizationId();
  const existing = await findConnection(organizationId, XERO_PAYROLL_PROVIDER);
  const config = {
    ...(existing?.config ?? {}),
    payrollCalendarId: input.payrollCalendarId.trim(),
    autoSyncOnLock: input.autoSyncOnLock,
  };
  const status = textField(config, "accessToken") ? "active" : (existing?.status ?? "inactive");
  await writeConnection(existing, organizationId, XERO_PAYROLL_PROVIDER, status, config);
}

export async function saveMyobPayrollSettings(input: {
  companyFileId: string;
  autoSyncOnLock: boolean;
}): Promise<void> {
  const organizationId = await requireOrganizationId();
  const existing = await findConnection(organizationId, MYOB_ACCOUNTRIGHT_PROVIDER);
  const config = {
    ...(existing?.config ?? {}),
    companyFileId: input.companyFileId.trim(),
    autoSyncOnLock: input.autoSyncOnLock,
  };
  const status = textField(config, "accessToken") ? "active" : (existing?.status ?? "inactive");
  await writeConnection(existing, organizationId, MYOB_ACCOUNTRIGHT_PROVIDER, status, config);
}

function settingsFrom(row: ConnectionRow | null, idKey: "payrollCalendarId" | "companyFileId") {
  const config = row?.config ?? {};
  return {
    connected: row?.status === "active" && Boolean(textField(config, "accessToken")),
    id: textField(config, idKey),
    autoSyncOnLock: config.autoSyncOnLock === true,
  };
}

export async function getAuAccountingSettings(): Promise<{ xero: XeroSettingsView; myob: MyobSettingsView }> {
  const organizationId = await requireOrganizationId();
  const [xero, myob] = await Promise.all([
    findConnection(organizationId, XERO_PAYROLL_PROVIDER),
    findConnection(organizationId, MYOB_ACCOUNTRIGHT_PROVIDER),
  ]);
  const xeroSettings = settingsFrom(xero, "payrollCalendarId");
  const myobSettings = settingsFrom(myob, "companyFileId");
  return {
    xero: {
      connected: xeroSettings.connected,
      payrollCalendarId: xeroSettings.id,
      autoSyncOnLock: xeroSettings.autoSyncOnLock,
    },
    myob: {
      connected: myobSettings.connected,
      companyFileId: myobSettings.id,
      autoSyncOnLock: myobSettings.autoSyncOnLock,
    },
  };
}

export async function listAuAutoSyncConnections(organizationId: string): Promise<AuAutoSyncConnection[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("integration_connections")
    .select("provider, status, config")
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .in("provider", [...AU_ACCOUNTING_PROVIDERS]);
  if (error) throw new Error(error.message);

  const connections: AuAutoSyncConnection[] = [];
  for (const row of data ?? []) {
    if (row.provider !== XERO_PAYROLL_PROVIDER && row.provider !== MYOB_ACCOUNTRIGHT_PROVIDER) continue;
    const config = configOf(row.config);
    if (config.enabled === false || config.autoSyncOnLock !== true) continue;
    const accessToken = textField(config, "accessToken");
    if (!accessToken) continue;
    connections.push({
      provider: row.provider,
      accessToken,
      tenantId: textField(config, "tenantId") || null,
      companyFileId: textField(config, "companyFileId") || null,
      apiKey: textField(config, "apiKey") || null,
      payrollCalendarId: textField(config, "payrollCalendarId") || null,
    });
  }
  return connections;
}
