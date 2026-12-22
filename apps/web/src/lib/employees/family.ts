import { todayInKualaLumpur } from "@/lib/benefits/plan-rules";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  validateDependent,
  validateEmergencyContact,
  type DependentType,
} from "./profile-change-rules";

export type EmergencyContactRecord = {
  id: string;
  name: string;
  relationship: string | null;
  phone: string;
};

export type DependentRecord = {
  id: string;
  type: DependentType;
  name: string;
  icNumber: string | null;
  /** Set by HR. Staff cannot change it because it feeds the tax profile. */
  isWorking: boolean | null;
  dateOfBirth: string | null;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUuid(id: string, message: string): string {
  if (!UUID_PATTERN.test(id)) throw new Error(message);
  return id;
}

export async function listOwnFamily(): Promise<{
  contacts: EmergencyContactRecord[];
  dependents: DependentRecord[];
}> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const admin = createAdminClient();

  const [contactResult, dependentResult] = await Promise.all([
    admin
      .from("employee_emergency_contacts")
      .select("id, name, relationship, phone, created_at")
      .eq("employee_id", employeeId)
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: true }),
    admin
      .from("employee_dependents")
      .select("id, dependent_type, full_name, ic_number, is_working, date_of_birth, created_at")
      .eq("employee_id", employeeId)
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: true }),
  ]);
  if (contactResult.error) throw new Error(contactResult.error.message);
  if (dependentResult.error) throw new Error(dependentResult.error.message);

  return {
    contacts: (contactResult.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      relationship: row.relationship,
      phone: row.phone,
    })),
    dependents: (dependentResult.data ?? []).map((row) => ({
      id: row.id,
      type: row.dependent_type as DependentType,
      name: row.full_name,
      icNumber: row.ic_number,
      isWorking: row.is_working,
      dateOfBirth: row.date_of_birth,
    })),
  };
}

export type EmergencyContactInput = { name: string; relationship: string; phone: string };

export async function saveEmergencyContact(id: string | null, input: EmergencyContactInput) {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const values = validateEmergencyContact(input);
  const admin = createAdminClient();

  if (id) {
    const { data, error } = await admin
      .from("employee_emergency_contacts")
      .update({ name: values.name, relationship: values.relationship, phone: values.phone })
      .eq("id", requireUuid(id, "Contact not found."))
      .eq("employee_id", employeeId)
      .eq("organization_id", organizationId)
      .select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("Contact not found.");
    return;
  }

  const { error } = await admin.from("employee_emergency_contacts").insert({
    organization_id: organizationId,
    employee_id: employeeId,
    name: values.name,
    relationship: values.relationship,
    phone: values.phone,
  });
  if (error) throw new Error(error.message);
}

export async function deleteEmergencyContact(id: string): Promise<void> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_emergency_contacts")
    .delete()
    .eq("id", requireUuid(id, "Contact not found."))
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Contact not found.");
}

export type DependentInput = { type: string; name: string; ic: string; dateOfBirth: string };

export async function saveDependent(id: string | null, input: DependentInput) {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const values = validateDependent({ ...input, today: todayInKualaLumpur() });
  const admin = createAdminClient();

  // One spouse record per employee. Check when adding a spouse or turning a record into one.
  if (values.type === "spouse") {
    let query = admin
      .from("employee_dependents")
      .select("id")
      .eq("employee_id", employeeId)
      .eq("organization_id", organizationId)
      .eq("dependent_type", "spouse");
    if (id) query = query.neq("id", id);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    if (data?.length) throw new Error("A spouse is already listed. Edit that record instead.");
  }

  // is_working is never written here: HR sets it because it feeds the tax profile.
  const row = {
    dependent_type: values.type,
    full_name: values.name,
    ic_number: values.ic,
    date_of_birth: values.dateOfBirth,
  };

  if (id) {
    const { data, error } = await admin
      .from("employee_dependents")
      .update(row)
      .eq("id", requireUuid(id, "Dependent not found."))
      .eq("employee_id", employeeId)
      .eq("organization_id", organizationId)
      .select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("Dependent not found.");
    return;
  }

  const { error } = await admin.from("employee_dependents").insert({
    organization_id: organizationId,
    employee_id: employeeId,
    ...row,
    is_working: null,
  });
  if (error) throw new Error(error.message);
}

export async function deleteDependent(id: string): Promise<void> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_dependents")
    .delete()
    .eq("id", requireUuid(id, "Dependent not found."))
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Dependent not found.");
}
