import {
  eaMaternityEligibility,
  eaPaternityEligibility,
} from "@hrms/domain";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type LeaveClient = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

function kindForName(name: string): "maternity" | "paternity" | null {
  const lower = name.toLowerCase();
  if (lower.includes("maternity")) return "maternity";
  if (lower.includes("paternity")) return "paternity";
  return null;
}

/** Blocks maternity / paternity applications that fail EA 1955 ss.37 and 60FA. */
export async function assertParentalLeaveEligibility(params: {
  organizationId: string;
  employeeId: string;
  leaveTypeId: string;
  asOf: string;
  client?: LeaveClient;
}): Promise<void> {
  const supabase = params.client ?? (await createClient());
  const { data: leaveType } = await supabase
    .from("leave_types")
    .select("name")
    .eq("organization_id", params.organizationId)
    .eq("id", params.leaveTypeId)
    .maybeSingle();
  const kind = leaveType?.name ? kindForName(leaveType.name) : null;
  if (!kind) return;

  const { data: org } = await supabase
    .from("organizations")
    .select("country")
    .eq("id", params.organizationId)
    .maybeSingle();
  if (org?.country === "AU") return;

  const { data: employee } = await supabase
    .from("employees")
    .select(
      "join_date, employee_profiles(gender, marital_status), employee_dependents(dependent_type)",
    )
    .eq("organization_id", params.organizationId)
    .eq("id", params.employeeId)
    .maybeSingle();
  if (!employee) throw new Error("Employee not found.");

  const profile = Array.isArray(employee.employee_profiles)
    ? employee.employee_profiles[0]
    : employee.employee_profiles;
  const children = (employee.employee_dependents ?? []).filter(
    (row: { dependent_type?: string | null }) => row.dependent_type === "child",
  ).length;

  if (kind === "maternity") {
    const result = eaMaternityEligibility({
      gender: profile?.gender,
      survivingChildren: children,
      joinDate: employee.join_date,
      asOf: params.asOf,
    });
    if (!result.eligible) throw new Error(result.reason ?? "Not eligible for maternity leave.");
    if (!result.paid) {
      throw new Error(
        result.reason ??
          "Paid maternity leave is not available. Ask HR to record unpaid maternity leave.",
      );
    }
    return;
  }

  const { count } = await supabase
    .from("leave_requests")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", params.organizationId)
    .eq("employee_id", params.employeeId)
    .eq("leave_type_id", params.leaveTypeId)
    .in("status", ["approved", "pending"]);

  const result = eaPaternityEligibility({
    gender: profile?.gender,
    maritalStatus: profile?.marital_status,
    joinDate: employee.join_date,
    asOf: params.asOf,
    priorConfinements: count ?? 0,
  });
  if (!result.eligible) throw new Error(result.reason ?? "Not eligible for paternity leave.");
}
