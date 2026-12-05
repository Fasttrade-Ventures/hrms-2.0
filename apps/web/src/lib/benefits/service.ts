import { visibleBenefits } from "@hrms/domain";

import { requireRole } from "@/lib/auth/session";
import {
  requireOrganizationId,
  requireOrganizationIdForWrite,
} from "@/lib/auth/organization-context";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { createAdminClient } from "@/lib/supabase/admin";

export type BenefitRecord = {
  id: string;
  title: string;
  description: string;
  discountText: string;
  url: string | null;
  active: boolean;
};

export type StaffBenefit = {
  id: string;
  title: string;
  description: string;
  discountText: string;
  url: string | null;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanText(value: string, limit: number, label: string): string {
  const trimmed = value.trim();
  if (trimmed.length > limit) {
    throw new Error(`${label} must be ${limit} characters or fewer.`);
  }
  return trimmed;
}

function cleanUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 2000) {
    throw new Error("Link must be 2000 characters or fewer.");
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Enter a link starting with https://.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Enter a link starting with https://.");
  }
  return url.toString();
}

async function listBenefitRows(organizationId: string): Promise<BenefitRecord[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_benefits")
    .select("id, title, description, discount_text, url, active, created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    discountText: row.discount_text ?? "",
    url: row.url,
    active: row.active,
  }));
}

export async function listBenefitsForHr(): Promise<BenefitRecord[]> {
  await requireRole("hr_administrator", "organization_owner");
  const organizationId = await requireOrganizationId();
  const rows = await listBenefitRows(organizationId);
  return rows.slice().reverse();
}

export async function listBenefitsForEmployee(): Promise<StaffBenefit[]> {
  const { organizationId } = await requireEmployeeContext();
  const rows = (await listBenefitRows(organizationId)).slice().reverse();
  const visible = visibleBenefits(rows);
  const active = rows.filter((row) => row.active);

  return visible.map((item, index) => ({
    id: active[index]?.id ?? `${item.title}-${index}`,
    title: item.title,
    description: active[index]?.description ?? "",
    discountText: item.discountText,
    url: active[index]?.url ?? null,
  }));
}

export async function createEmployeeBenefit(input: {
  title: string;
  description: string;
  discountText: string;
  url: string;
  active: boolean;
}): Promise<void> {
  await requireRole("hr_administrator", "organization_owner");
  const organizationId = await requireOrganizationIdForWrite();
  const title = cleanText(input.title, 120, "Title");
  if (!title) throw new Error("Enter a title.");
  const description = cleanText(input.description, 1000, "Description");
  const discountText = cleanText(input.discountText, 200, "Discount");
  const url = cleanUrl(input.url);

  const admin = createAdminClient();
  const { error } = await admin.from("employee_benefits").insert({
    organization_id: organizationId,
    title,
    description,
    discount_text: discountText,
    url,
    active: input.active,
  });
  if (error) throw new Error(error.message);
}

export async function setEmployeeBenefitActive(id: string, active: boolean): Promise<void> {
  await requireRole("hr_administrator", "organization_owner");
  const organizationId = await requireOrganizationIdForWrite();
  if (!UUID_PATTERN.test(id)) throw new Error("Benefit not found.");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_benefits")
    .update({ active })
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Benefit not found.");
}
