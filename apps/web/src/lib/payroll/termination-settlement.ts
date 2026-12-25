import { requireRole } from "@/lib/auth/session";
import { requireOrganizationIdForWrite } from "@/lib/auth/organization-context";
import { createClient } from "@/lib/supabase/server";

export async function saveTerminationSettlement(input: {
  employeeId: string;
  lastWorkingDate: string | null;
  terminationKind: string | null;
  noticeMode: string | null;
  unusedLeaveDays: number | null;
  includeBenefit: boolean;
}): Promise<void> {
  await requireRole("hr_administrator");
  const organizationId = await requireOrganizationIdForWrite();
  if (input.unusedLeaveDays != null && (!Number.isFinite(input.unusedLeaveDays) || input.unusedLeaveDays < 0)) {
    throw new Error("Unused leave days must be zero or greater.");
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("employees")
    .update({
      last_working_date: input.lastWorkingDate,
      termination_kind: input.terminationKind,
      notice_mode: input.noticeMode,
      unused_leave_days: input.unusedLeaveDays,
      termination_include_benefit: input.includeBenefit,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.employeeId)
    .eq("organization_id", organizationId);
  if (error) throw new Error(error.message);
}
