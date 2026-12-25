import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loadLeaveFloorContext, withStatutoryLeaveFloor } from "@/lib/leave/statutory-floor";
import {
  getReplacementCreditBalance,
  isReplacementLeaveType,
} from "@/lib/leave/replacement-credit";

export type LeaveBalanceSnapshot = {
  leaveTypeId: string;
  leaveTypeName: string;
  isUnpaid: boolean;
  entitlementDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
};

export type BalanceClient = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

/**
 * Compute remaining entitlement for one leave type for an employee.
 * Counts approved + pending requests against entitlement (annual leave uses employee fields).
 */
export async function getLeaveBalanceForType(
  organizationId: string,
  employeeId: string,
  leaveTypeId: string,
  client?: BalanceClient,
  options?: { excludeRequestId?: string },
): Promise<LeaveBalanceSnapshot> {
  const supabase = client ?? (await createClient());

  let requestsQuery = supabase
    .from("leave_requests")
    .select("id, days, status")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .eq("leave_type_id", leaveTypeId)
    .in("status", ["pending", "approved"]);

  if (options?.excludeRequestId) {
    requestsQuery = requestsQuery.neq("id", options.excludeRequestId);
  }

  const [typeResult, employeeResult, requestsResult] = await Promise.all([
    supabase
      .from("leave_types")
      .select("id, name, entitlement_days, is_unpaid, code")
      .eq("organization_id", organizationId)
      .eq("id", leaveTypeId)
      .maybeSingle(),
    supabase
      .from("employees")
      .select("annual_leave_entitlement, annual_leave_carry_forward, employee_profiles(employment_basis, ordinary_hours_per_week, is_shiftworker)")
      .eq("organization_id", organizationId)
      .eq("id", employeeId)
      .maybeSingle(),
    requestsQuery,
  ]);

  if (typeResult.error) throw new Error(typeResult.error.message);
  if (!typeResult.data) throw new Error("Leave type not found.");
  if (requestsResult.error) throw new Error(requestsResult.error.message);

  const type = typeResult.data;

  if (isReplacementLeaveType(type.name)) {
    const repBal = await getReplacementCreditBalance(
      organizationId,
      employeeId,
      supabase,
      { excludeLeaveRequestId: options?.excludeRequestId },
    );
    return {
      leaveTypeId: type.id,
      leaveTypeName: type.name,
      isUnpaid: Boolean(type.is_unpaid),
      entitlementDays: repBal.totalApprovedCredits,
      usedDays: repBal.usedDays,
      pendingDays: repBal.pendingDays,
      remainingDays: repBal.remainingDays,
    };
  }

  const matching = requestsResult.data ?? [];
  const usedDays = matching
    .filter((row) => row.status === "approved")
    .reduce((sum, row) => sum + Number(row.days), 0);
  const pendingDays = matching
    .filter((row) => row.status === "pending")
    .reduce((sum, row) => sum + Number(row.days), 0);

  const floor = await loadLeaveFloorContext(supabase as never, organizationId, employeeId);
  let entitlementDays = withStatutoryLeaveFloor(floor, type.name, Number(type.entitlement_days));
  if (type.name.toLowerCase() === "annual leave" && employeeResult.data) {
    entitlementDays =
      withStatutoryLeaveFloor(floor, type.name, Number(employeeResult.data.annual_leave_entitlement ?? 14)) +
      Number(employeeResult.data.annual_leave_carry_forward ?? 0);
    const profile = Array.isArray(employeeResult.data.employee_profiles)
      ? employeeResult.data.employee_profiles[0]
      : employeeResult.data.employee_profiles;
    if (!floor.isMalaysia && profile?.employment_basis === "casual") entitlementDays = 0;
    if (!floor.isMalaysia && profile?.is_shiftworker) {
      entitlementDays =
        Math.max(entitlementDays - Number(employeeResult.data.annual_leave_carry_forward ?? 0), 25) +
        Number(employeeResult.data.annual_leave_carry_forward ?? 0);
    }
    const ordinary = Number(profile?.ordinary_hours_per_week ?? 0);
    if (!floor.isMalaysia && profile?.employment_basis === "part_time" && ordinary > 0) {
      const weeks = profile?.is_shiftworker ? 5 : 4;
      entitlementDays = Math.round(((weeks * ordinary) / 7.6) * 100) / 100 +
        Number(employeeResult.data.annual_leave_carry_forward ?? 0);
    }
  }
  if (!floor.isMalaysia && (type as { code?: string | null }).code === "nes_personal") {
    const profile = Array.isArray(employeeResult.data?.employee_profiles)
      ? employeeResult.data?.employee_profiles[0]
      : employeeResult.data?.employee_profiles;
    const ordinary = Number(profile?.ordinary_hours_per_week ?? 0);
    if (profile?.employment_basis === "casual") entitlementDays = 0;
    else if (profile?.employment_basis === "part_time" && ordinary > 0) {
      entitlementDays = Math.round(((10 / 38) * ordinary / 7.6) * 100) / 100;
    }
  }
  if ((type as { code?: string | null }).code === "nes_compassionate") {
    entitlementDays = usedDays + pendingDays + 2;
  }

  return {
    leaveTypeId: type.id,
    leaveTypeName: type.name,
    isUnpaid: Boolean(type.is_unpaid),
    entitlementDays,
    usedDays,
    pendingDays,
    remainingDays: Math.max(0, entitlementDays - usedDays - pendingDays),
  };
}

/**
 * Reject when requested days exceed remaining balance (paid leave only).
 * When `allowOverride` is true and an override reason is provided, over-balance is allowed.
 */
export async function assertLeaveBalance(params: {
  organizationId: string;
  employeeId: string;
  leaveTypeId: string;
  days: number;
  allowOverride?: boolean;
  overrideReason?: string | null;
  client?: BalanceClient;
  excludeRequestId?: string;
}): Promise<LeaveBalanceSnapshot> {
  const balance = await getLeaveBalanceForType(
    params.organizationId,
    params.employeeId,
    params.leaveTypeId,
    params.client,
    { excludeRequestId: params.excludeRequestId },
  );

  if (balance.isUnpaid) {
    return balance;
  }

  if (params.days <= balance.remainingDays) {
    return balance;
  }

  const reason = params.overrideReason?.trim() ?? "";
  if (params.allowOverride && reason.length >= 3) {
    return balance;
  }

  if (params.allowOverride) {
    throw new Error(
      `Insufficient leave balance (remaining ${balance.remainingDays} day(s)). Provide an override reason (min 3 characters) to proceed.`,
    );
  }

  throw new Error(
    `Insufficient leave balance. Remaining: ${balance.remainingDays} day(s).`,
  );
}
