import { cache } from "react";
import { redirect } from "next/navigation";

import type { EntitlementProvider, ModuleKey } from "@hrms/platform";
import { createDbEntitlementProvider, createEnvEntitlementProvider } from "@hrms/platform";

import { dashboardPathForRoles } from "@/lib/auth/redirect";
import { getSession } from "@/lib/auth/session";
import { getEffectiveOrganizationId } from "@/lib/auth/organization-context";
import { getImpersonationOrgId } from "@/lib/platform/impersonation-cookie";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const getEntitlements = cache(async (): Promise<EntitlementProvider> => {
  const organizationId = await getEffectiveOrganizationId();
  if (!organizationId) {
    return createEnvEntitlementProvider();
  }

  const impersonating = Boolean(await getImpersonationOrgId());
  const supabase = impersonating ? createAdminClient() : await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .select("product_tier, module_flags, legacy_modules")
    .eq("id", organizationId)
    .maybeSingle();

  if (error || !data) {
    return createEnvEntitlementProvider();
  }

  return createDbEntitlementProvider({
    tier: data.product_tier,
    modules: (data.module_flags ?? {}) as Partial<Record<ModuleKey, boolean>>,
    legacyModules: (data.legacy_modules ?? []) as ModuleKey[],
  });
});

export async function requireModule(module: ModuleKey): Promise<void> {
  const entitlements = await getEntitlements();
  if (entitlements.hasModule(module)) return;

  const session = await getSession();
  redirect(session ? dashboardPathForRoles(session.membership.roles) : "/auth/login");
}

export async function requireProfessionalTier(): Promise<void> {
  const entitlements = await getEntitlements();
  if (entitlements.tier === "core") {
    redirect("/unauthorized?reason=tier");
  }
}

export async function hasModule(module: ModuleKey): Promise<boolean> {
  const entitlements = await getEntitlements();
  return entitlements.hasModule(module);
}
