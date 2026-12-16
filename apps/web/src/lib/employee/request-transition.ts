import { callAtomicRpc } from "@/lib/supabase/rpc-fallback";
import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type EmployeeRequestTransitionParams = {
  supabase: SupabaseClient;
  organizationId: string;
  employeeId: string;
  actorUserId: string;
  sourceTable: "leave_requests" | "claims" | "overtime_requests";
  sourceId: string;
  action: "cancel" | "revoke";
  approvalRequestId: string | null;
  priorStatus: string;
  reason?: string;
  now: string;
};

export type EmployeeRequestTransitionResult = {
  stepId: string | null;
};

/**
 * Atomically transitions an employee request (`leave_requests`, `claims`, or `overtime_requests`)
 * along with its linked `approval_requests` and `approval_steps` rows.
 * Uses `cancel_or_revoke_request_atomic` RPC when available and falls back to Compare-And-Swap updates.
 */
export async function transitionEmployeeRequestStatus(
  params: EmployeeRequestTransitionParams,
): Promise<EmployeeRequestTransitionResult> {
  const {
    supabase,
    organizationId,
    employeeId,
    actorUserId,
    sourceTable,
    sourceId,
    action,
    approvalRequestId,
    priorStatus,
    reason,
    now,
  } = params;

  // Runs as service_role: the caller has already resolved employeeId from the session and
  // checked ownership, and the RPC re-checks employee_id/organization_id on the row it locks.
  const rpc = await callAtomicRpc<unknown>("cancel_or_revoke_request_atomic", {
    p_organization_id: organizationId,
    p_employee_id: employeeId,
    p_actor_user_id: actorUserId,
    p_source_table: sourceTable,
    p_source_id: sourceId,
    p_action: action,
    p_reason: reason ?? null,
    p_now: now,
  });
  if (rpc.handled && rpc.data) {
    const row = (Array.isArray(rpc.data) ? rpc.data[0] : rpc.data) as
      | { step_id?: string | null }
      | undefined;
    return { stepId: row?.step_id ?? null };
  }

  const targetStatus = action === "cancel" ? "cancelled" : "revoked";
  const allowedPriorStatuses =
    action === "cancel" && sourceTable === "leave_requests"
      ? ["pending", "draft"]
      : [priorStatus];

  const sourcePatch: Record<string, unknown> = { status: targetStatus, updated_at: now };

  const { data: claimedSource, error: updateError } = await supabase
    .from(sourceTable)
    .update(sourcePatch)
    .eq("id", sourceId)
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .in("status", allowedPriorStatuses)
    .select("id")
    .maybeSingle();

  if (updateError) throw new Error(updateError.message);
  if (!claimedSource) {
    throw new Error(
      action === "cancel"
        ? "This request can no longer be cancelled because its status has already changed."
        : "This request can no longer be revoked because its status has already changed.",
    );
  }

  let stepId: string | null = null;

  if (approvalRequestId) {
    const { data: appReq } = await supabase
      .from("approval_requests")
      .select("id, payload")
      .eq("id", approvalRequestId)
      .eq("organization_id", organizationId)
      .maybeSingle();

    const payloadPatch =
      action === "cancel"
        ? {
            cancellationReason: reason ?? null,
            cancelledByUserId: actorUserId,
            cancelledAt: now,
          }
        : {
            revokeReason: reason ?? null,
            revokedByUserId: actorUserId,
            revokedAt: now,
          };

    await supabase
      .from("approval_requests")
      .update({
        status: targetStatus,
        resolved_at: now,
        payload: {
          ...(typeof appReq?.payload === "object" && appReq?.payload !== null
            ? appReq.payload
            : {}),
          ...payloadPatch,
        },
      })
      .eq("id", approvalRequestId)
      .eq("organization_id", organizationId)
      .in("status", allowedPriorStatuses);

    if (action === "cancel") {
      const { data: pendingStep } = await supabase
        .from("approval_steps")
        .select("id, approver_employee_id")
        .eq("approval_request_id", approvalRequestId)
        .eq("organization_id", organizationId)
        .eq("status", "pending")
        .maybeSingle();

      if (pendingStep) {
        stepId = pendingStep.id;
        await supabase
          .from("approval_steps")
          .update({
            status: "cancelled",
            acted_at: now,
            comment: reason ? `Cancelled by employee: ${reason}` : "Cancelled by employee",
          })
          .eq("id", pendingStep.id)
          .eq("organization_id", organizationId)
          .eq("status", "pending");
      }
    } else {
      const { data: lastStep } = await supabase
        .from("approval_steps")
        .select("id, approver_employee_id")
        .eq("approval_request_id", approvalRequestId)
        .eq("organization_id", organizationId)
        .order("step_order", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (lastStep) {
        stepId = lastStep.id;
        await supabase
          .from("approval_steps")
          .update({
            status: "revoked",
            acted_at: now,
            comment: reason ? `Revoked by employee: ${reason}` : "Revoked by employee",
          })
          .eq("id", lastStep.id)
          .eq("organization_id", organizationId);
      }
    }
  }

  return { stepId };
}
