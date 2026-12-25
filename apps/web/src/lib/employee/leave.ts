import type { LeaveRequestInput } from "@hrms/validation";
import { hoursToDays, transition } from "@hrms/domain";
import { leaveRequestDays } from "@/lib/leave/request-days";

import { submitForApproval, resolveUserIdForEmployee } from "@/lib/approvals/service";
import { logAuditEvent } from "@/lib/audit/log-event";
import { requireAuth } from "@/lib/auth/session";
import { queueNotification } from "@/lib/notifications/queue";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizationIdForWrite } from "@/lib/auth/organization-context";
import { expireOverduePendingLeaves } from "@/lib/leave/expiry";
import { isReplacementLeaveType } from "@/lib/leave/replacement-credit";
import { transitionEmployeeRequestStatus } from "@/lib/employee/request-transition";
import { callAtomicRpc } from "@/lib/supabase/rpc-fallback";
import { createAdminClient } from "@/lib/supabase/admin";


export type LeaveTypeOption = {
  id: string;
  name: string;
  entitlementDays: number;
  isUnpaid: boolean;
  requiresAttachment: boolean;
};

export type LeaveRequestRow = {
  id: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  halfDay: boolean;
  days: number;
  reason: string | null;
  status: string;
  createdAt: string;
  attachmentFileId?: string | null;
  attachmentFileName?: string | null;
  approvalRequestId?: string | null;
};

export type LeaveBalanceRow = {
  leaveTypeId: string;
  leaveTypeName: string;
  entitlementDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
};

export async function requireEmployeeContext() {
  const session = await requireAuth();
  const employeeId = session.membership.employeeId;

  if (!employeeId) {
    throw new Error("No employee record linked to this account.");
  }

  return {
    session,
    employeeId,
    organizationId: await requireOrganizationIdForWrite(),
  };
}

export async function listLeaveTypes(): Promise<LeaveTypeOption[]> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();

  const { data: allowedData } = await supabase
    .from("employee_allowed_leave_types")
    .select("leave_type_id")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId);

  const allowedIds = (allowedData ?? []).map((row) => row.leave_type_id);

  const { data: repRows } = await supabase
    .from("leave_types")
    .select("id")
    .eq("organization_id", organizationId)
    .ilike("name", "%replacement%");
  const repIds = (repRows ?? []).map((r) => r.id);

  // Intentional policy: empty allow-list means all org leave types are available.
  // Replacement leave is always available if the organization has created/earned it.
  const query = supabase
    .from("leave_types")
    .select("id, name, entitlement_days, is_unpaid, requires_attachment")
    .eq("organization_id", organizationId);

  if (allowedIds.length > 0) {
    query.in("id", Array.from(new Set([...allowedIds, ...repIds])));
  }

  const { data, error } = await query.order("name");

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    entitlementDays: Number(row.entitlement_days),
    isUnpaid: row.is_unpaid,
    requiresAttachment: row.requires_attachment,
  }));
}

export async function listLeaveRequests(): Promise<LeaveRequestRow[]> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  await expireOverduePendingLeaves({ organizationId, employeeId }).catch(console.error);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("leave_requests")
    .select("id, start_date, end_date, half_day, days, reason, status, created_at, leave_types(name), approval_request_id")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id,
    leaveTypeName: (row.leave_types as { name?: string } | null)?.name ?? "Leave",
    startDate: row.start_date,
    endDate: row.end_date,
    halfDay: row.half_day,
    days: Number(row.days),
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
    approvalRequestId: row.approval_request_id,
  }));
}

export async function getLeaveRequest(requestId: string): Promise<LeaveRequestRow | null> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  await expireOverduePendingLeaves({ organizationId, employeeId }).catch(console.error);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("leave_requests")
    .select("id, start_date, end_date, half_day, days, reason, status, created_at, attachment_file_id, approval_request_id, leave_types(name), file_objects(file_name)")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .eq("id", requestId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const file = Array.isArray(data.file_objects) ? data.file_objects[0] : data.file_objects;

  return {
    id: data.id,
    leaveTypeName: (data.leave_types as { name?: string } | null)?.name ?? "Leave",
    startDate: data.start_date,
    endDate: data.end_date,
    halfDay: data.half_day,
    days: Number(data.days),
    reason: data.reason,
    status: data.status,
    createdAt: data.created_at,
    attachmentFileId: data.attachment_file_id,
    attachmentFileName: (file as { file_name?: string } | null)?.file_name ?? null,
    approvalRequestId: data.approval_request_id,
  };
}

export async function getLeaveBalances(): Promise<LeaveBalanceRow[]> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  await expireOverduePendingLeaves({ organizationId, employeeId }).catch(console.error);
  const supabase = await createClient();

  const { data: allowedData } = await supabase
    .from("employee_allowed_leave_types")
    .select("leave_type_id")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId);

  const allowedIds = (allowedData ?? []).map((row) => row.leave_type_id);

  const { data: repRows } = await supabase
    .from("leave_types")
    .select("id")
    .eq("organization_id", organizationId)
    .ilike("name", "%replacement%");
  const repIds = (repRows ?? []).map((r) => r.id);

  const typesQuery = supabase
    .from("leave_types")
    .select("id, name, entitlement_days")
    .eq("organization_id", organizationId);

  if (allowedIds.length > 0) {
    typesQuery.in("id", Array.from(new Set([...allowedIds, ...repIds])));
  }

  const [employeeResult, typesResult, requestsResult] = await Promise.all([
    supabase
      .from("employees")
      .select("annual_leave_entitlement, annual_leave_carry_forward")
      .eq("organization_id", organizationId)
      .eq("id", employeeId)
      .maybeSingle(),
    typesQuery,
    supabase
      .from("leave_requests")
      .select("leave_type_id, days, status")
      .eq("organization_id", organizationId)
      .eq("employee_id", employeeId)
      .in("status", ["pending", "approved"]),
  ]);

  if (typesResult.error) throw new Error(typesResult.error.message);
  if (requestsResult.error) throw new Error(requestsResult.error.message);

  const hasReplacement = (typesResult.data ?? []).some((t) => isReplacementLeaveType(t.name));
  const { getReplacementCreditBalance } = await import("@/lib/leave/replacement-credit");
  const repBal = hasReplacement
    ? await getReplacementCreditBalance(organizationId, employeeId, supabase)
    : null;

  const { loadLeaveFloorContext, withStatutoryLeaveFloor } = await import("@/lib/leave/statutory-floor");
  const floor = await loadLeaveFloorContext(supabase as never, organizationId, employeeId);

  return (typesResult.data ?? []).map((type) => {
    if (isReplacementLeaveType(type.name) && repBal) {
      return {
        leaveTypeId: type.id,
        leaveTypeName: type.name,
        entitlementDays: repBal.totalApprovedCredits,
        usedDays: repBal.usedDays,
        pendingDays: repBal.pendingDays,
        remainingDays: repBal.remainingDays,
      };
    }

    const matching = (requestsResult.data ?? []).filter((row) => row.leave_type_id === type.id);
    const usedDays = matching
      .filter((row) => row.status === "approved")
      .reduce((sum, row) => sum + Number(row.days), 0);
    const pendingDays = matching
      .filter((row) => row.status === "pending")
      .reduce((sum, row) => sum + Number(row.days), 0);

    let entitlementDays = withStatutoryLeaveFloor(floor, type.name, Number(type.entitlement_days));
    if (type.name.toLowerCase() === "annual leave" && employeeResult?.data) {
      entitlementDays =
        withStatutoryLeaveFloor(floor, type.name, Number(employeeResult.data.annual_leave_entitlement ?? 14)) +
        Number(employeeResult.data.annual_leave_carry_forward ?? 0);
    }

    return {
      leaveTypeId: type.id,
      leaveTypeName: type.name,
      entitlementDays,
      usedDays,
      pendingDays,
      remainingDays: Math.max(0, entitlementDays - usedDays - pendingDays),
    };
  });
}

export function calculateLeaveDays(
  input: LeaveRequestInput,
  options?: { holidays?: string[] },
): number {
  if (input.endDate < input.startDate) {
    throw new Error("End date must be on or after start date.");
  }

  return leaveRequestDays(input.startDate, input.endDate, input.halfDay, options?.holidays);
}

/**
 * Undo a leave row whose submitForApproval call failed, but only if it was never linked to an
 * approval request. Once linked, the request is live (approver can see it), so a later failure
 * such as a notification error must not delete it.
 */
async function rollbackUnsubmittedLeave(
  organizationId: string,
  employeeId: string,
  leaveId: string,
): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: leave } = await admin
      .from("leave_requests")
      .select("id, approval_request_id")
      .eq("id", leaveId)
      .eq("organization_id", organizationId)
      .eq("employee_id", employeeId)
      .maybeSingle();
    if (!leave || leave.approval_request_id) return;

    // An approval request may have been inserted before the link step failed; remove it so the
    // approver isn't left with a request pointing at a deleted leave. Steps cascade.
    await admin
      .from("approval_requests")
      .delete()
      .eq("organization_id", organizationId)
      .eq("requester_employee_id", employeeId)
      .eq("payload->>sourceTable", "leave_requests")
      .eq("payload->>sourceId", leaveId);

    await admin
      .from("leave_requests")
      .delete()
      .eq("id", leaveId)
      .eq("organization_id", organizationId)
      .eq("employee_id", employeeId)
      .is("approval_request_id", null);
  } catch (cleanupError) {
    console.error(`Failed to roll back unsubmitted leave request ${leaveId}:`, cleanupError);
  }
}

export async function createLeaveRequest(
  input: LeaveRequestInput,
  options?: { hours?: number },
): Promise<string> {
  const session = await requireAuth();
  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();

  const { assertLeaveTypeAllowed } = await import("@/lib/leave/allowlist");
  await assertLeaveTypeAllowed({ organizationId, employeeId, leaveTypeId: input.leaveTypeId });

  const { assertNoOverlappingLeave } = await import("@/lib/leave/overlap");
  await assertNoOverlappingLeave({
    organizationId,
    employeeId,
    startDate: input.startDate,
    endDate: input.endDate,
  });

  const { loadLeaveHolidayDates } = await import("@/lib/leave/holidays");
  const holidays = await loadLeaveHolidayDates(organizationId);
  const { loadLeaveUnits } = await import("@/lib/leave/units");
  const units = await loadLeaveUnits(supabase, organizationId);
  let days: number;
  let halfDay = input.halfDay;
  if (units.country === "AU") {
    // Australia enters hours. Leave is still stored in days (hours / standard day hours).
    const hours = options?.hours;
    if (hours === undefined || !Number.isFinite(hours) || hours <= 0) {
      throw new Error("Enter the number of leave hours.");
    }
    const available = calculateLeaveDays({ ...input, halfDay: false }, { holidays });
    // leave_requests.days is numeric(6,2).
    days = Math.round(hoursToDays(hours, units.standardDayHours) * 100) / 100;
    if (days <= 0) throw new Error("Enter the number of leave hours.");
    if (days > available) {
      throw new Error("Leave hours are more than the working hours in the selected dates.");
    }
    halfDay = input.startDate === input.endDate && days < 1;
  } else {
    if (options?.hours !== undefined) {
      throw new Error("Leave is entered in days for this organization.");
    }
    days = calculateLeaveDays(input, { holidays });
  }

  const { assertLeaveDatesAllowed } = await import("@/lib/leave/blackout");
  await assertLeaveDatesAllowed(organizationId, input.leaveTypeId, input.startDate, input.endDate);

  const { data: leaveType } = await supabase
    .from("leave_types")
    .select("name")
    .eq("organization_id", organizationId)
    .eq("id", input.leaveTypeId)
    .maybeSingle();

  let attachmentFileName = null;
  if (input.attachmentFileId) {
    const { data: fileObj } = await supabase
      .from("file_objects")
      .select("file_name")
      .eq("organization_id", organizationId)
      .eq("id", input.attachmentFileId)
      .maybeSingle();
    attachmentFileName = fileObj?.file_name ?? null;
  }

  let data: { id: string } | null = null;
  const { assertLeaveBalance } = await import("@/lib/leave/balance");
  await assertLeaveBalance({
    organizationId,
    employeeId,
    leaveTypeId: input.leaveTypeId,
    days,
  });
  const { assertParentalLeaveEligibility } = await import("@/lib/leave/parental-eligibility");
  await assertParentalLeaveEligibility({
    organizationId,
    employeeId,
    leaveTypeId: input.leaveTypeId,
    asOf: input.startDate,
  });
  // Runs as service_role: employeeId and organizationId come from the session above.
  const rpc = await callAtomicRpc<unknown>("create_leave_request_atomic", {
    p_organization_id: organizationId,
    p_employee_id: employeeId,
    p_leave_type_id: input.leaveTypeId,
    p_start_date: input.startDate,
    p_end_date: input.endDate,
    p_half_day: halfDay,
    p_days: days,
    p_reason: input.reason ?? null,
    p_attachment_file_id: input.attachmentFileId ?? null,
  });
  if (rpc.handled && typeof rpc.data === "string" && rpc.data.length > 0) {
    data = { id: rpc.data };
  }

  if (!data) {
    const { data: inserted, error } = await supabase
      .from("leave_requests")
      .insert({
        organization_id: organizationId,
        employee_id: employeeId,
        leave_type_id: input.leaveTypeId,
        start_date: input.startDate,
        end_date: input.endDate,
        half_day: halfDay,
        days,
        reason: input.reason ?? null,
        status: "draft",
        attachment_file_id: input.attachmentFileId ?? null,
      })
      .select("id")
      .single();

    if (error || !inserted) {
      throw new Error(error?.message ?? "Failed to create leave request.");
    }
    data = inserted;

    if (isReplacementLeaveType(leaveType?.name)) {
      try {
        const { consumeReplacementCredits } = await import("@/lib/leave/replacement-credit");
        await consumeReplacementCredits({
          organizationId,
          employeeId,
          leaveRequestId: data.id,
          days,
          actorUserId: session.user.id,
          client: supabase,
        });
      } catch (err) {
        await supabase.from("leave_requests").delete().eq("id", data.id);
        throw err;
      }
    }
  }

  try {
    await submitForApproval({
      organizationId,
      requesterEmployeeId: employeeId,
      requestType: "leave",
      sourceTable: "leave_requests",
      sourceId: data.id,
      actorUserId: session.user.id,
      payload: {
        leaveTypeName: leaveType?.name ?? "Leave",
        startDate: input.startDate,
        endDate: input.endDate,
        days,
        reason: input.reason ?? null,
        attachmentFileId: input.attachmentFileId ?? null,
        attachmentFileName,
      },
    });
  } catch (err) {
    await rollbackUnsubmittedLeave(organizationId, employeeId, data.id);
    throw err;
  }

  const { emitLeaveWebhook } = await import("@/lib/integrations/webhooks/emit");
  await emitLeaveWebhook(
    organizationId,
    "leave.submitted",
    { requestId: data.id, employeeId, days },
    `leave-submitted:${data.id}`,
  );

  return data.id;
}

export async function cancelLeaveRequest(requestId: string, reason?: string): Promise<void> {
  const { employeeId, organizationId, session } = await requireEmployeeContext();
  const supabase = await createClient();

  const { data: request, error: fetchError } = await supabase
    .from("leave_requests")
    .select("id, status, approval_request_id, start_date, end_date, days")
    .eq("id", requestId)
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (fetchError) throw new Error(fetchError.message);
  if (!request) throw new Error("Leave request not found.");

  if (request.status !== "pending" && request.status !== "draft") {
    throw new Error(`Cannot cancel a leave request with status "${request.status}". Only pending requests can be cancelled.`);
  }

  transition(request.status as "pending" | "draft", "cancel");
  const now = new Date().toISOString();

  const { stepId: pendingStepId } = await transitionEmployeeRequestStatus({
    supabase,
    organizationId,
    employeeId,
    actorUserId: session.user.id,
    sourceTable: "leave_requests",
    sourceId: requestId,
    action: "cancel",
    approvalRequestId: request.approval_request_id,
    priorStatus: request.status,
    reason,
    now,
  });

  const { restoreReplacementCredits } = await import("@/lib/leave/replacement-credit");
  await restoreReplacementCredits({
    organizationId,
    leaveRequestId: requestId,
    actorUserId: session.user.id,
    client: supabase,
  });

  await logAuditEvent({
    organizationId,
    actorUserId: session.user.id,
    action: "leave.cancelled",
    resourceType: "leave",
    resourceId: requestId,
    metadata: { reason: reason ?? null, days: request.days },
  });

  // Collect all recipient approvers (assigned step approvers + direct manager)
  const targetApproverIds = new Set<string>();
  if (request.approval_request_id) {
    const { data: allSteps } = await supabase
      .from("approval_steps")
      .select("approver_employee_id, escalation_employee_id, escalated_from_employee_id")
      .eq("approval_request_id", request.approval_request_id)
      .eq("organization_id", organizationId);

    if (allSteps) {
      for (const st of allSteps) {
        if (st.approver_employee_id) targetApproverIds.add(st.approver_employee_id);
        if (st.escalation_employee_id) targetApproverIds.add(st.escalation_employee_id);
        if (st.escalated_from_employee_id) targetApproverIds.add(st.escalated_from_employee_id);
      }
    }
  }

  const { data: empRecord } = await supabase
    .from("employees")
    .select("manager_employee_id")
    .eq("id", employeeId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (empRecord?.manager_employee_id) {
    targetApproverIds.add(empRecord.manager_employee_id);
  }

  const actorName = session.user.fullName || session.user.email || "Employee";
  for (const approverId of targetApproverIds) {
    const managerUserId = await resolveUserIdForEmployee(organizationId, approverId);
    if (managerUserId && managerUserId !== session.user.id) {
      await queueNotification({
        organizationId,
        recipientUserId: managerUserId,
        channel: "in_app",
        template: "approval.cancel",
        payload: {
          requestId: request.approval_request_id,
          requestType: "leave",
          sourceId: requestId,
          stepId: pendingStepId,
          actorName,
          reason: reason ?? null,
          href: pendingStepId ? `/manager/approvals/${pendingStepId}` : `/employee/leave/${requestId}`,
        },
        idempotencyKey: `leave-cancelled-${requestId}-${managerUserId}`,
      });

      const { sendWebPushNotification } = await import("@/lib/notifications/web-push");
      await sendWebPushNotification({
        organizationId,
        recipientUserId: managerUserId,
        title: "Leave Request Cancelled",
        body: reason ? `${actorName} cancelled their leave request: "${reason}"` : `${actorName} cancelled their leave request.`,
        url: pendingStepId ? `/manager/approvals/${pendingStepId}` : "/manager/approvals",
        tag: `leave-cancelled-${requestId}`,
      }).catch(() => undefined);
    }
  }

  const { emitLeaveWebhook } = await import("@/lib/integrations/webhooks/emit");
  await emitLeaveWebhook(
    organizationId,
    "leave.cancelled",
    { requestId, employeeId, days: request.days, reason: reason ?? null },
    `leave-cancelled:${requestId}`,
  );
}

export async function revokeLeaveRequest(requestId: string, reason?: string): Promise<void> {
  const { employeeId, organizationId, session } = await requireEmployeeContext();
  const supabase = await createClient();

  const { data: request, error: fetchError } = await supabase
    .from("leave_requests")
    .select("id, status, approval_request_id, start_date, end_date, days")
    .eq("id", requestId)
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (fetchError) throw new Error(fetchError.message);
  if (!request) throw new Error("Leave request not found.");

  if (request.status !== "approved") {
    throw new Error(`Cannot revoke a leave request with status "${request.status}". Only approved requests can be revoked.`);
  }

  transition("approved", "revoke");
  const now = new Date().toISOString();

  const { stepId: lastStepId } = await transitionEmployeeRequestStatus({
    supabase,
    organizationId,
    employeeId,
    actorUserId: session.user.id,
    sourceTable: "leave_requests",
    sourceId: requestId,
    action: "revoke",
    approvalRequestId: request.approval_request_id,
    priorStatus: request.status,
    reason,
    now,
  });

  const { restoreReplacementCredits } = await import("@/lib/leave/replacement-credit");
  await restoreReplacementCredits({
    organizationId,
    leaveRequestId: requestId,
    actorUserId: session.user.id,
    client: supabase,
  });

  await logAuditEvent({
    organizationId,
    actorUserId: session.user.id,
    action: "leave.revoked",
    resourceType: "leave",
    resourceId: requestId,
    metadata: { reason: reason ?? null, days: request.days },
  });

  // Collect all recipient approvers (assigned step approvers + direct manager)
  const targetApproverIds = new Set<string>();
  if (request.approval_request_id) {
    const { data: allSteps } = await supabase
      .from("approval_steps")
      .select("approver_employee_id, escalation_employee_id, escalated_from_employee_id")
      .eq("approval_request_id", request.approval_request_id)
      .eq("organization_id", organizationId);

    if (allSteps) {
      for (const st of allSteps) {
        if (st.approver_employee_id) targetApproverIds.add(st.approver_employee_id);
        if (st.escalation_employee_id) targetApproverIds.add(st.escalation_employee_id);
        if (st.escalated_from_employee_id) targetApproverIds.add(st.escalated_from_employee_id);
      }
    }
  }

  const { data: empRecord } = await supabase
    .from("employees")
    .select("manager_employee_id")
    .eq("id", employeeId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (empRecord?.manager_employee_id) {
    targetApproverIds.add(empRecord.manager_employee_id);
  }

  const actorName = session.user.fullName || session.user.email || "Employee";
  for (const approverId of targetApproverIds) {
    const managerUserId = await resolveUserIdForEmployee(organizationId, approverId);
    if (managerUserId && managerUserId !== session.user.id) {
      await queueNotification({
        organizationId,
        recipientUserId: managerUserId,
        channel: "in_app",
        template: "approval.revoke",
        payload: {
          requestId: request.approval_request_id,
          requestType: "leave",
          sourceId: requestId,
          stepId: lastStepId,
          actorName,
          reason: reason ?? null,
          href: lastStepId ? `/manager/approvals/${lastStepId}` : `/employee/leave/${requestId}`,
        },
        idempotencyKey: `leave-revoked-${requestId}-${managerUserId}`,
      });

      const { sendWebPushNotification } = await import("@/lib/notifications/web-push");
      await sendWebPushNotification({
        organizationId,
        recipientUserId: managerUserId,
        title: "Leave Request Revoked",
        body: reason ? `${actorName} revoked their approved leave: "${reason}"` : `${actorName} revoked their approved leave.`,
        url: lastStepId ? `/manager/approvals/${lastStepId}` : "/manager/approvals",
        tag: `leave-revoked-${requestId}`,
      }).catch(() => undefined);
    }
  }

  const { emitLeaveWebhook } = await import("@/lib/integrations/webhooks/emit");
  await emitLeaveWebhook(
    organizationId,
    "leave.revoked",
    { requestId, employeeId, days: request.days, reason: reason ?? null },
    `leave-revoked:${requestId}`,
  );
}

