import { selfServicePatch } from "@hrms/domain";

import { requireEmployeeContext } from "@/lib/employee/leave";
import { createAdminClient } from "@/lib/supabase/admin";

/** Writes phone and address for the signed-in employee. Other profile columns stay untouched. */
export async function updateOwnContactDetails(formData: FormData): Promise<void> {
  const { employeeId, organizationId } = await requireEmployeeContext();

  const input: Record<string, string | null> = Object.create(null);
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") input[key] = value;
  }

  const patch = selfServicePatch(input);
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_profiles")
    .update({
      phone: patch.phone,
      address_line1: patch.addressLine1,
      address_line2: patch.addressLine2,
      city: patch.city,
      state: patch.state,
      postcode: patch.postcode,
      updated_at: new Date().toISOString(),
    })
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .select("employee_id");

  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Your profile could not be updated.");
}
