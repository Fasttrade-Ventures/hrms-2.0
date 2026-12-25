import {
  EA_HOSPITALISATION_AGGREGATE_DAYS,
  EA_MATERNITY_LEAVE_DAYS,
  EA_PATERNITY_LEAVE_DAYS,
  NES_COMPASSIONATE_DAYS_PER_OCCASION,
  NES_FDV_LEAVE_DAYS,
  NES_PERSONAL_CARERS_DAYS,
  PAYROLL_SEED_COMPONENTS,
  defaultAnnualLeaveDays,
} from "@hrms/domain";
import type { SupabaseClient } from "@supabase/supabase-js";

import { bundledAwardPacks } from "../payroll/au/bundled";

const LEAVE_TYPES = [
  { name: "Annual Leave", entitlement_days: 14, requires_attachment: false, is_unpaid: false },
  { name: "Medical Leave", entitlement_days: 14, requires_attachment: true, is_unpaid: false },
  { name: "Hospitalization Leave", entitlement_days: EA_HOSPITALISATION_AGGREGATE_DAYS, requires_attachment: true, is_unpaid: false },
  { name: "Maternity Leave", entitlement_days: EA_MATERNITY_LEAVE_DAYS, requires_attachment: true, is_unpaid: false },
  { name: "Paternity Leave", entitlement_days: EA_PATERNITY_LEAVE_DAYS, requires_attachment: true, is_unpaid: false },
  { name: "Unpaid Leave", entitlement_days: 0, requires_attachment: false, is_unpaid: true },
  { name: "Replacement Leave", entitlement_days: 0, requires_attachment: false, is_unpaid: false },
] as const;

const AU_LEAVE_TYPES = [
  {
    name: "Annual leave",
    entitlement_days: defaultAnnualLeaveDays("AU"),
    requires_attachment: false,
    is_unpaid: false,
    code: "nes_annual",
  },
  {
    name: "Personal/carer's leave",
    entitlement_days: NES_PERSONAL_CARERS_DAYS,
    requires_attachment: false,
    is_unpaid: false,
    code: "nes_personal",
  },
  {
    name: "Compassionate leave",
    entitlement_days: NES_COMPASSIONATE_DAYS_PER_OCCASION,
    requires_attachment: false,
    is_unpaid: false,
    code: "nes_compassionate",
  },
  {
    name: "Family and domestic violence leave",
    entitlement_days: NES_FDV_LEAVE_DAYS,
    requires_attachment: false,
    is_unpaid: false,
    code: "nes_fdv",
  },
  {
    name: "Unpaid leave",
    entitlement_days: 0,
    requires_attachment: false,
    is_unpaid: true,
    code: "unpaid",
  },
  {
    name: "Parental leave",
    entitlement_days: 0,
    requires_attachment: true,
    is_unpaid: true,
    code: "nes_parental",
  },
  {
    name: "Long service leave",
    entitlement_days: 0,
    requires_attachment: false,
    is_unpaid: false,
    code: "lsl",
  },
] as const;

const CLAIM_TYPES = [
  { name: "Medical", max_amount: 500 },
  { name: "Transport", max_amount: 200 },
  { name: "Meal", max_amount: 100 },
  { name: "Other", max_amount: null },
] as const;

/** Loads the bundled Fair Work award packs. A pack the company already has is skipped. */
export async function seedBundledAwardPacks(
  admin: SupabaseClient,
  organizationId: string,
): Promise<number> {
  const packs = bundledAwardPacks();
  const { error } = await admin.from("award_packs").upsert(
    packs.map(({ checksum, pack }) => ({
      organization_id: organizationId,
      name: pack.name,
      source_url: pack.sourceUrl,
      effective_from: pack.effectiveFrom,
      checksum,
      payload: pack,
    })),
    { onConflict: "organization_id,checksum", ignoreDuplicates: true },
  );
  if (error) throw new Error(`award_packs: ${error.message}`);
  return packs.length;
}

/**
 * Provisioning seeds the Malaysian leave catalog before a company switches to Australia.
 * Drops those types unless a leave request already uses one.
 */
export async function removeUnusedMalaysianLeaveTypes(
  admin: SupabaseClient,
  organizationId: string,
): Promise<number> {
  const { data: types, error } = await admin
    .from("leave_types")
    .select("id")
    .eq("organization_id", organizationId)
    .is("code", null)
    .in(
      "name",
      LEAVE_TYPES.map((type) => type.name),
    );
  if (error) throw new Error(`leave_types: ${error.message}`);
  let removed = 0;
  for (const type of types ?? []) {
    const { count, error: countError } = await admin
      .from("leave_requests")
      .select("id", { count: "exact", head: true })
      .eq("leave_type_id", type.id);
    if (countError) throw new Error(`leave_requests: ${countError.message}`);
    if (count) continue;
    const { error: deleteError } = await admin
      .from("leave_types")
      .delete()
      .eq("id", type.id)
      .eq("organization_id", organizationId);
    if (deleteError) throw new Error(`leave_types: ${deleteError.message}`);
    removed += 1;
  }
  return removed;
}

/**
 * Idempotent leave / claim / payroll catalog seed for a single organization.
 * Safe to call on provision and from CLI seed scripts.
 */
export async function seedOrgCatalogs(
  admin: SupabaseClient,
  organizationId: string,
  country: "MY" | "AU" = "MY",
): Promise<{
  leaveTypes: number;
  claimTypes: number;
  payrollComponents: number;
  awardPacks: number;
}> {
  let leaveTypes = 0;
  let claimTypes = 0;
  let payrollComponents = 0;

  const leaveCatalog = country === "AU" ? AU_LEAVE_TYPES : LEAVE_TYPES;
  for (const type of leaveCatalog) {
    const { error } = await admin.from("leave_types").upsert(
      { organization_id: organizationId, ...type },
      { onConflict: "organization_id,name", ignoreDuplicates: true },
    );
    if (error && !error.message.includes("duplicate")) {
      throw new Error(`leave_types: ${error.message}`);
    }
    leaveTypes += 1;
  }

  for (const type of CLAIM_TYPES) {
    const { error } = await admin.from("claim_types").upsert(
      { organization_id: organizationId, ...type },
      { onConflict: "organization_id,name", ignoreDuplicates: true },
    );
    if (error && !error.message.includes("duplicate")) {
      throw new Error(`claim_types: ${error.message}`);
    }
    claimTypes += 1;
  }

  const { data: existingComponents } = await admin
    .from("payroll_components")
    .select("code")
    .eq("organization_id", organizationId);
  const existingCodes = new Set((existingComponents ?? []).map((row) => row.code));
  const missingComponents = PAYROLL_SEED_COMPONENTS.filter((component) => !existingCodes.has(component.code));

  if (missingComponents.length > 0) {
    const { error: payrollError } = await admin.from("payroll_components").insert(
      missingComponents.map((component) => ({
        organization_id: organizationId,
        code: component.code,
        name: component.name,
        component_type: component.componentType,
        is_epf: component.isEpf,
        is_socso: component.isSocso,
        is_eis: component.isEis,
        is_pcb: component.isPcb,
        is_hrdf: component.isHrdf,
        is_system: component.isSystem,
        is_active: true,
        sort_order: component.sortOrder,
      })),
    );
    if (payrollError) {
      throw new Error(`payroll_components: ${payrollError.message}`);
    }
    payrollComponents = missingComponents.length;
  }

  if (country === "AU") await removeUnusedMalaysianLeaveTypes(admin, organizationId);
  const awardPacks = country === "AU" ? await seedBundledAwardPacks(admin, organizationId) : 0;

  return { leaveTypes, claimTypes, payrollComponents, awardPacks };
}
