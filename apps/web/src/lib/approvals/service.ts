import { revalidatePath } from "next/cache";
import type { ApprovalEvent } from "@hrms/domain";

import { logAuditEvent } from "@/lib/audit/log-event";
import { employeeRequestDetailHref } from "@/lib/notifications/links";
import { queueNotification } from "@/lib/notifications/queue";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { callAtomicRpc } from "@/lib/supabase/rpc-fallback";

import { summarizeApprovalPayload } from "./inbox";
import {
  REQUEST_TYPE_LABELS,
  type ApprovalRequestType,
  type ApprovalSourceTable,
  type ApproverType,
  type ApprovalWorkflowConfig,
  type EscalationAction,
} from "./types";

type SubmitApprovalInput = {
  organizationId: string;
  requesterEmployeeId: string;
  requestType: ApprovalRequestType;
  sourceTable: ApprovalSourceTable;
  sourceId: string;
  payload: Record<string, unknown>;
  actorUserId: string;
  client?: ReturnType<typeof createAdminClient> | Awaited<ReturnType<typeof createClient>>;
};

type ActOnApprovalInput = {
  stepId: string;
  actorEmployeeId: string | null;
  actorUserId: string;
  organizationId: string;
  event: Extract<ApprovalEvent, "approve" | "reject">;
  comment?: string;
  hrOverride?: boolean;
};

export type ResolvedApprovalStep = {
  stepOrder: number;
  stepLabel: string;
  approverEmployeeId: string | null;
  timeoutDays: number | null;
  escalationAction: EscalationAction;
  escalationEmployeeId: string | null;
};

export function extractApprovalEmailDetails(
  requestType: ApprovalRequestType,
  payload: Record<string, unknown>,
  currencyPrefix = "RM ",
): Array<{ label: string; value: string }> {
  const details: Array<{ label: string; value: string }> = [];

  if (requestType === "claim") {
    if (payload.claimTypeName) details.push({ label: "Category", value: String(payload.claimTypeName) });
    if (payload.amount) details.push({ label: "Amount", value: `${currencyPrefix}${Number(payload.amount).toFixed(2)}` });
    if (payload.receiptDate) details.push({ label: "Receipt Date", value: String(payload.receiptDate) });
    if (payload.isMileage) {
      if (payload.distanceKm) details.push({ label: "Distance", value: `${payload.distanceKm} km` });
      if (payload.origin && payload.destination) {
        details.push({ label: "Route", value: `${payload.origin} → ${payload.destination}` });
      }
    }
    if (payload.attachmentFileName) {
      details.push({ label: "Receipt", value: String(payload.attachmentFileName) });
    } else if (payload.attachmentFileId) {
      details.push({ label: "Receipt", value: "Attached file" });
    }
    if (payload.description) {
      details.push({ label: "Description", value: String(payload.description) });
    }
  } else if (requestType === "leave") {
    if (payload.leaveTypeName) details.push({ label: "Leave Type", value: String(payload.leaveTypeName) });
    if (payload.startDate && payload.endDate) {
      details.push({
        label: "Period",
        value: payload.startDate === payload.endDate ? String(payload.startDate) : `${payload.startDate} to ${payload.endDate}`,
      });
    }
    if (payload.days != null) details.push({ label: "Duration", value: `${payload.days} day(s)` });
    if (payload.reason) details.push({ label: "Reason", value: String(payload.reason) });
    if (payload.attachmentFileName) {
      details.push({ label: "Attachment", value: String(payload.attachmentFileName) });
    } else if (payload.attachmentFileId) {
      details.push({ label: "Attachment", value: "Attached document" });
    }
  } else if (requestType === "overtime") {
    if (payload.workDate) details.push({ label: "Work Date", value: String(payload.workDate) });
    if (payload.hours) details.push({ label: "Hours", value: `${payload.hours}h` });
    if (payload.rateType) details.push({ label: "Rate", value: `${payload.rateType}x` });
    if (payload.reason) details.push({ label: "Reason", value: String(payload.reason) });
  } else if (requestType === "replacement_credit") {
    if (payload.workDate) details.push({ label: "Work Date", value: String(payload.workDate) });
    if (payload.creditDays != null) details.push({ label: "Credit Days", value: `${payload.creditDays} day(s)` });
    if (payload.description) details.push({ label: "Description", value: String(payload.description) });
  } else if (requestType === "late") {
    if (payload.requestDate) details.push({ label: "Date", value: String(payload.requestDate) });
    if (payload.actualArrivalTime) details.push({ label: "Arrival Time", value: String(payload.actualArrivalTime) });
    if (payload.reason) details.push({ label: "Reason", value: String(payload.reason) });
  } else if (requestType === "attendance") {
    if (payload.requestDate) details.push({ label: "Date", value: String(payload.requestDate) });
    if (payload.clockInTime) details.push({ label: "Clock In", value: String(payload.clockInTime) });
    if (payload.clockOutTime) details.push({ label: "Clock Out", value: String(payload.clockOutTime) });
    if (payload.reason) details.push({ label: "Reason", value: String(payload.reason) });
  } else if (requestType === "custom_form") {
    if (payload.formName) details.push({ label: "Form", value: String(payload.formName) });
    if (Array.isArray(payload.answers)) {
      for (const answer of payload.answers as Array<{ label?: unknown; value?: unknown }>) {
        if (typeof answer?.label === "string" && answer.value != null && answer.value !== "") {
          details.push({ label: answer.label, value: String(answer.value) });
        }
      }
      return details;
    }
    for (const [key, value] of Object.entries(payload)) {
      if (key === "formName" || key === "sourceTable" || key === "sourceId") continue;
      if (value == null || value === "") continue;
      details.push({ label: key, value: String(value) });
    }
  }

  return details;
}

export function triggerOutboxDispatch(): void {
  import("@/lib/notifications/process-outbox")
    .then(({ processNotificationOutbox }) => processNotificationOutbox(20))
    .catch(() => {});
}

export async function resolveUserIdForEmployee(
  organizationId: string,
  employeeId: string,
  client?: ReturnType<typeof createAdminClient> | Awaited<ReturnType<typeof createClient>>,
): Promise<string | null> {
  let admin: ReturnType<typeof createAdminClient> | Awaited<ReturnType<typeof createClient>>;
  try {
    admin = client ?? createAdminClient();
  } catch {
    return null;
  }
  const { data, error } = await admin
    .from("organization_memberships")
    .select("user_id")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .maybeSingle();

  if (error) return null;
  return data?.user_id ?? null;
}

export async function resolveApprovalChain(params: {
  organizationId: string;
  requesterEmployeeId: string;
  requestType: ApprovalRequestType;
  client?: ReturnType<typeof createAdminClient> | Awaited<ReturnType<typeof createClient>>;
}): Promise<ResolvedApprovalStep[]> {
  const supabase = params.client ?? (await createClient());

  const { data: requester } = await supabase
    .from("employees")
    .select("id, manager_employee_id, department_id")
    .eq("organization_id", params.organizationId)
    .eq("id", params.requesterEmployeeId)
    .maybeSingle();

  const { data: workflow } = await supabase
    .from("approval_workflows")
    .select(`
      id,
      name,
      approval_workflow_steps (
        id,
        step_order,
        step_label,
        approver_type,
        specific_employee_id,
        timeout_days,
        escalation_action,
        escalation_employee_id
      )
    `)
    .eq("organization_id", params.organizationId)
    .eq("request_type", params.requestType)
    .eq("is_active", true)
    .maybeSingle();

  const workflowSteps = (workflow?.approval_workflow_steps ?? []) as {
    step_order: number;
    step_label: string;
    approver_type: ApproverType;
    specific_employee_id: string | null;
    timeout_days: number | null;
    escalation_action: EscalationAction;
    escalation_employee_id: string | null;
  }[];

  if (workflowSteps.length > 0) {
    workflowSteps.sort((a, b) => a.step_order - b.step_order);
    const resolvedSteps: ResolvedApprovalStep[] = [];

    for (const step of workflowSteps) {
      let approverId: string | null = null;

      if (step.approver_type === "manager") {
        if (step.step_order === 1) {
          approverId = requester?.manager_employee_id ?? null;
        } else {
          const prevApproverId = resolvedSteps[step.step_order - 2]?.approverEmployeeId ?? requester?.manager_employee_id;
          if (prevApproverId) {
            const { data: mgr } = await supabase
              .from("employees")
              .select("manager_employee_id")
              .eq("organization_id", params.organizationId)
              .eq("id", prevApproverId)
              .maybeSingle();
            approverId = mgr?.manager_employee_id ?? prevApproverId;
          }
        }
      } else if (step.approver_type === "department_head") {
        if (requester?.department_id) {
          const { data: dept } = await supabase
            .from("departments")
            .select("head_employee_id")
            .eq("organization_id", params.organizationId)
            .eq("id", requester.department_id)
            .maybeSingle();
          approverId = dept?.head_employee_id ?? null;
        }
        if (!approverId) {
          approverId = requester?.manager_employee_id ?? null;
        }
      } else if (step.approver_type === "specific_employee") {
        approverId = step.specific_employee_id;
      } else if (step.approver_type === "hr_admin") {
        const { data: hrMembership } = await supabase
          .from("organization_memberships")
          .select("employee_id")
          .eq("organization_id", params.organizationId)
          .contains("roles", ["hr_administrator"])
          .not("employee_id", "is", null)
          .limit(1)
          .maybeSingle();
        approverId = hrMembership?.employee_id ?? null;
      }

      resolvedSteps.push({
        stepOrder: step.step_order,
        stepLabel: step.step_label || `Step ${step.step_order}`,
        approverEmployeeId: approverId,
        timeoutDays: step.timeout_days ?? 3,
        escalationAction: step.escalation_action ?? "escalate_to_manager_of_manager",
        escalationEmployeeId: step.escalation_employee_id ?? null,
      });
    }

    return resolvedSteps;
  }

  return [
    {
      stepOrder: 1,
      stepLabel: "Line Manager",
      approverEmployeeId: requester?.manager_employee_id ?? null,
      timeoutDays: 3,
      escalationAction: "escalate_to_manager_of_manager",
      escalationEmployeeId: null,
    },
  ];
}

export async function submitForApproval(input: SubmitApprovalInput): Promise<string> {
  const supabase = input.client ?? (await createClient());

  const chain = await resolveApprovalChain({
    organizationId: input.organizationId,
    requesterEmployeeId: input.requesterEmployeeId,
    requestType: input.requestType,
    client: supabase,
  });

  const { data: request, error: requestError } = await supabase
    .from("approval_requests")
    .insert({
      organization_id: input.organizationId,
      request_type: input.requestType,
      requester_employee_id: input.requesterEmployeeId,
      status: "pending",
      payload: {
        ...input.payload,
        sourceTable: input.sourceTable,
        sourceId: input.sourceId,
      },
      submitted_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (requestError || !request) {
    throw new Error(requestError?.message ?? "Failed to create approval request.");
  }

  const stepRows = chain.map((stepConfig) => {
    const isFirstStep = stepConfig.stepOrder === 1;
    const dueDate = isFirstStep && stepConfig.timeoutDays
      ? new Date(Date.now() + stepConfig.timeoutDays * 86400000).toISOString()
      : null;

    return {
      approval_request_id: request.id,
      organization_id: input.organizationId,
      step_order: stepConfig.stepOrder,
      step_label: stepConfig.stepLabel,
      approver_employee_id: stepConfig.approverEmployeeId,
      status: isFirstStep ? "pending" : "draft",
      timeout_days: stepConfig.timeoutDays,
      due_date: dueDate,
      escalation_action: stepConfig.escalationAction,
      escalation_employee_id: stepConfig.escalationEmployeeId,
    };
  });

  const { data: createdSteps, error: stepsError } = await supabase
    .from("approval_steps")
    .insert(stepRows)
    .select("id, step_order, approver_employee_id, status, due_date");

  if (stepsError) throw new Error(stepsError.message);

  // Only link a source row that is still unsubmitted. create_leave_request_atomic inserts leave as
  // "pending" (so concurrent overlap/balance checks see it), so a cancel can land before this point.
  const { data: linkedSource, error: linkError } = await supabase
    .from(input.sourceTable)
    .update({ approval_request_id: request.id, status: "pending" })
    .eq("id", input.sourceId)
    .eq("organization_id", input.organizationId)
    .in("status", ["draft", "pending"])
    .is("approval_request_id", null)
    .select("id")
    .maybeSingle();

  if (linkError) throw new Error(linkError.message);
  if (!linkedSource) {
    await createAdminClient()
      .from("approval_requests")
      .delete()
      .eq("id", request.id)
      .eq("organization_id", input.organizationId);
    throw new Error("This request was changed before it could be submitted. Please refresh and try again.");
  }

  const firstStep = (createdSteps ?? []).find((s) => s.step_order === 1);
  const requestTypeLabel = REQUEST_TYPE_LABELS[input.requestType] ?? "Request";
  const requestSummary = summarizeApprovalPayload(input.requestType, input.payload);
  const details = extractApprovalEmailDetails(input.requestType, input.payload);

  const { data: requester } = await supabase
    .from("employees")
    .select("id, full_name, employee_number, email")
    .eq("organization_id", input.organizationId)
    .eq("id", input.requesterEmployeeId)
    .maybeSingle();

  if (firstStep?.approver_employee_id) {
    const managerUserId = await resolveUserIdForEmployee(
      input.organizationId,
      firstStep.approver_employee_id,
      supabase,
    );

    const { data: approverEmp } = await supabase
      .from("employees")
      .select("id, full_name, email")
      .eq("organization_id", input.organizationId)
      .eq("id", firstStep.approver_employee_id)
      .maybeSingle();

    await queueNotification({
      organizationId: input.organizationId,
      recipientUserId: managerUserId,
      channel: "in_app",
      template: "approval.pending",
      payload: {
        requestId: request.id,
        requestType: input.requestType,
        requesterEmployeeId: input.requesterEmployeeId,
        sourceId: input.sourceId,
        stepId: firstStep.id,
        href: `/manager/approvals/${firstStep.id}`,
        requesterName: requester?.full_name ?? "Employee",
        requestSummary,
      },
      idempotencyKey: `approval-pending-${request.id}`,
    });

    if (managerUserId) {
      await queueNotification({
        organizationId: input.organizationId,
        recipientUserId: managerUserId,
        channel: "email",
        template: "approval.pending",
        payload: {
          recipientName: approverEmp?.full_name ?? "Approver",
          recipientEmail: approverEmp?.email,
          requesterName: requester?.full_name ?? "Employee",
          requesterEmployeeNumber: requester?.employee_number,
          requestType: input.requestType,
          requestTypeLabel,
          requestSummary,
          details,
          stepId: firstStep.id,
          href: `/manager/approvals/${firstStep.id}`,
          dueDate: firstStep.due_date,
        },
        idempotencyKey: `approval-pending-${request.id}:email`,
      });
    }
  }

  // Confirmation email for requester employee
  const requesterUserId = await resolveUserIdForEmployee(
    input.organizationId,
    input.requesterEmployeeId,
    supabase,
  );
  if (requesterUserId) {
    const detailHref = employeeRequestDetailHref(input.requestType, input.sourceId);
    await queueNotification({
      organizationId: input.organizationId,
      recipientUserId: requesterUserId,
      channel: "email",
      template: "approval.submitted",
      payload: {
        employeeName: requester?.full_name ?? "Employee",
        recipientEmail: requester?.email,
        requestType: input.requestType,
        requestTypeLabel,
        requestSummary,
        details,
        href: detailHref,
      },
      idempotencyKey: `approval-submitted-${request.id}:email`,
    });
  }

  triggerOutboxDispatch();

  await logAuditEvent({
    organizationId: input.organizationId,
    actorUserId: input.actorUserId,
    action: "approval.submitted",
    resourceType: input.requestType,
    resourceId: request.id,
    metadata: {
      sourceTable: input.sourceTable,
      sourceId: input.sourceId,
      totalSteps: chain.length,
    },
  });

  return request.id;
}

export async function actOnApproval(input: ActOnApprovalInput): Promise<void> {
  const supabase = await createClient();

  const { data: step, error: stepError } = await supabase
    .from("approval_steps")
    .select(
      "id, step_order, status, approver_employee_id, approval_request_id, timeout_days, approval_requests(id, status, request_type, requester_employee_id, payload)",
    )
    .eq("id", input.stepId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (stepError) throw new Error(stepError.message);
  if (!step) throw new Error("Approval step not found.");
  if (!input.hrOverride) {
    if (!input.actorEmployeeId) {
      throw new Error("Employee context is required to action this request.");
    }
    if (step.approver_employee_id !== input.actorEmployeeId) {
      throw new Error("You are not the approver for this request.");
    }
  }
  if (step.status !== "pending") {
    throw new Error("This approval step has already been actioned.");
  }

  const requestRaw = step.approval_requests;
  const request = (Array.isArray(requestRaw) ? requestRaw[0] : requestRaw) as {
    id: string;
    status: string;
    request_type: ApprovalRequestType;
    requester_employee_id: string;
    payload: Record<string, unknown>;
  };

  const now = new Date().toISOString();
  const sourceTable = request.payload.sourceTable as ApprovalSourceTable | undefined;
  const sourceId = request.payload.sourceId as string | undefined;

  if (input.event === "approve") {
    // Check if there are subsequent approval steps in this chain
    const { data: nextSteps, error: nextStepsError } = await supabase
      .from("approval_steps")
      .select("id, step_order, approver_employee_id, timeout_days, status")
      .eq("approval_request_id", request.id)
      .eq("organization_id", input.organizationId)
      .gt("step_order", step.step_order)
      .order("step_order", { ascending: true });

    if (nextStepsError) throw new Error(nextStepsError.message);

    let nextStep = nextSteps && nextSteps.length > 0 ? nextSteps[0] : null;

    // Validate leave balance before final approval (matches prior behavior)
    if (!nextStep && sourceTable === "leave_requests" && sourceId) {
      const admin = createAdminClient();
      const { data: leaveReq, error: leaveFetchError } = await admin
        .from("leave_requests")
        .select("employee_id, leave_type_id, days")
        .eq("id", sourceId)
        .eq("organization_id", input.organizationId)
        .maybeSingle();

      if (leaveFetchError) throw new Error(leaveFetchError.message);
      if (leaveReq) {
        const { assertLeaveBalance } = await import("@/lib/leave/balance");
        await assertLeaveBalance({
          organizationId: input.organizationId,
          employeeId: leaveReq.employee_id,
          leaveTypeId: leaveReq.leave_type_id,
          days: Number(leaveReq.days),
          allowOverride: input.hrOverride,
          overrideReason: input.comment,
          client: admin,
          excludeRequestId: sourceId,
        });
      }
    }

    // Prefer atomic Postgres RPC (FOR UPDATE across approval_requests + approval_steps + source table);
    // fall back to conditional Compare-And-Swap updates when the RPC isn't present (e.g. unit test mocks).
    let handledByRpc = false;
    let rpcOutcome: string | null = null;
    {
      const rpc = await callAtomicRpc<unknown>("act_on_approval_atomic", {
        p_organization_id: input.organizationId,
        p_step_id: input.stepId,
        p_actor_employee_id: input.actorEmployeeId,
        p_event: "approve",
        p_comment: input.comment ?? null,
        p_hr_override: Boolean(input.hrOverride),
        p_now: now,
      });
      const rpcRows = rpc.handled ? rpc.data : null;

      if (rpcRows) {
        const row = (Array.isArray(rpcRows) ? rpcRows[0] : rpcRows) as {
          outcome?: string;
          next_step_id?: string | null;
          next_step_order?: number | null;
          next_approver_employee_id?: string | null;
          next_due_date?: string | null;
        } | undefined;
        if (row?.outcome) {
          handledByRpc = true;
          rpcOutcome = row.outcome;
          if (row.outcome === "step_approved" && row.next_step_id) {
            nextStep = {
              id: row.next_step_id,
              step_order: row.next_step_order ?? step.step_order + 1,
              approver_employee_id: row.next_approver_employee_id ?? null,
              timeout_days: nextStep?.timeout_days ?? null,
              status: "pending",
            };
          } else {
            nextStep = null;
          }
        }
      }
    }

    if (nextStep) {
      const nextDueDate = nextStep.timeout_days
        ? new Date(Date.now() + nextStep.timeout_days * 86400000).toISOString()
        : null;

      if (!handledByRpc) {
        // Step 1 Approved -> Step 2 Pending (Compare-And-Swap on status = 'pending')
        const { data: claimedStep, error: updateCurrentStepError } = await supabase
          .from("approval_steps")
          .update({
            status: "approved",
            acted_at: now,
            comment: input.comment ?? null,
          })
          .eq("id", input.stepId)
          .eq("organization_id", input.organizationId)
          .eq("status", "pending")
          .select("id")
          .maybeSingle();

        if (updateCurrentStepError) throw new Error(updateCurrentStepError.message);
        if (!claimedStep) {
          throw new Error("This approval step has already been actioned.");
        }

        const { error: updateNextStepError } = await supabase
          .from("approval_steps")
          .update({
            status: "pending",
            due_date: nextDueDate,
          })
          .eq("id", nextStep.id)
          .eq("organization_id", input.organizationId)
          .eq("status", "draft");

        if (updateNextStepError) throw new Error(updateNextStepError.message);
      }

      // Notify next approver
      if (nextStep.approver_employee_id) {
        const nextApproverUserId = await resolveUserIdForEmployee(
          input.organizationId,
          nextStep.approver_employee_id,
          supabase,
        );

        const { data: nextApproverEmp } = await supabase
          .from("employees")
          .select("id, full_name, email")
          .eq("organization_id", input.organizationId)
          .eq("id", nextStep.approver_employee_id)
          .maybeSingle();

        const { data: requesterEmp } = await supabase
          .from("employees")
          .select("id, full_name, employee_number, email")
          .eq("organization_id", input.organizationId)
          .eq("id", request.requester_employee_id)
          .maybeSingle();

        const requestTypeLabel = REQUEST_TYPE_LABELS[request.request_type] ?? "Request";
        const requestSummary = summarizeApprovalPayload(request.request_type, request.payload);
        const details = extractApprovalEmailDetails(request.request_type, request.payload);

        await queueNotification({
          organizationId: input.organizationId,
          recipientUserId: nextApproverUserId,
          channel: "in_app",
          template: "approval.pending",
          payload: {
            requestId: request.id,
            requestType: request.request_type,
            requesterEmployeeId: request.requester_employee_id,
            sourceId: sourceId ?? null,
            stepId: nextStep.id,
            href: `/manager/approvals/${nextStep.id}`,
            requesterName: requesterEmp?.full_name ?? "Employee",
            requestSummary,
          },
          idempotencyKey: `approval-pending-${nextStep.id}`,
        });

        if (nextApproverUserId) {
          await queueNotification({
            organizationId: input.organizationId,
            recipientUserId: nextApproverUserId,
            channel: "email",
            template: "approval.pending",
            payload: {
              recipientName: nextApproverEmp?.full_name ?? "Approver",
              recipientEmail: nextApproverEmp?.email,
              requesterName: requesterEmp?.full_name ?? "Employee",
              requesterEmployeeNumber: requesterEmp?.employee_number,
              requestType: request.request_type,
              requestTypeLabel,
              requestSummary,
              details,
              stepId: nextStep.id,
              href: `/manager/approvals/${nextStep.id}`,
              dueDate: nextDueDate,
            },
            idempotencyKey: `approval-pending-${nextStep.id}:email`,
          });
        }

        triggerOutboxDispatch();
      }

      await logAuditEvent({
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "approval.step_approved",
        resourceType: request.request_type,
        resourceId: request.id,
        metadata: {
          stepId: input.stepId,
          stepOrder: step.step_order,
          nextStepId: nextStep.id,
          nextStepOrder: nextStep.step_order,
          comment: input.comment,
          hrOverride: input.hrOverride ?? false,
        },
      });

      revalidateAllApprovalCaches(sourceId, request.request_type);
      return;
    }

    if (!handledByRpc || rpcOutcome !== "approved") {
      // Final Approval (Compare-And-Swap on status = 'pending')
      const { data: claimedStep, error: updateStepError } = await supabase
        .from("approval_steps")
        .update({
          status: "approved",
          acted_at: now,
          comment: input.comment ?? null,
        })
        .eq("id", input.stepId)
        .eq("organization_id", input.organizationId)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();

      if (updateStepError) throw new Error(updateStepError.message);
      if (!claimedStep) {
        throw new Error("This approval step has already been actioned.");
      }

      const { data: claimedRequest, error: updateRequestError } = await supabase
        .from("approval_requests")
        .update({
          status: "approved",
          resolved_at: now,
        })
        .eq("id", request.id)
        .eq("organization_id", input.organizationId)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();

      if (updateRequestError) throw new Error(updateRequestError.message);
      if (!claimedRequest) {
        throw new Error("This approval request has already been resolved.");
      }

      if (sourceTable && sourceId) {
        const { error: sourceError } = await supabase
          .from(sourceTable)
          .update({ status: "approved" })
          .eq("id", sourceId)
          .eq("organization_id", input.organizationId)
          .in("status", ["pending", "draft"]);

        if (sourceError) throw new Error(sourceError.message);
      }
    }

    if (sourceTable === "attendance_requests" && sourceId) {
      const { applyApprovedAttendanceRequest } = await import(
        "@/lib/attendance/apply-approved-request"
      );
      await applyApprovedAttendanceRequest(input.organizationId, sourceId);
    }

    const requesterUserId = await resolveUserIdForEmployee(
      input.organizationId,
      request.requester_employee_id,
      supabase,
    );

    const detailHref =
      sourceId && request.request_type
        ? employeeRequestDetailHref(request.request_type, sourceId)
        : null;

    const requestSummary = summarizeApprovalPayload(request.request_type, request.payload);

    await queueNotification({
      organizationId: input.organizationId,
      recipientUserId: requesterUserId,
      channel: "in_app",
      template: "approval.approve",
      payload: {
        requestId: request.id,
        requestType: request.request_type,
        status: "approved",
        sourceId: sourceId ?? null,
        href: detailHref,
        requestSummary,
        comment: input.comment ?? null,
      },
      idempotencyKey: `approval-approve-${request.id}`,
    });

    if (requesterUserId) {
      const { data: requesterEmp } = await supabase
        .from("employees")
        .select("id, full_name, email")
        .eq("organization_id", input.organizationId)
        .eq("id", request.requester_employee_id)
        .maybeSingle();

      const requestTypeLabel = REQUEST_TYPE_LABELS[request.request_type] ?? "Request";

      await queueNotification({
        organizationId: input.organizationId,
        recipientUserId: requesterUserId,
        channel: "email",
        template: "approval.approve",
        payload: {
          employeeName: requesterEmp?.full_name ?? "Employee",
          recipientEmail: requesterEmp?.email,
          requestType: request.request_type,
          requestTypeLabel,
          requestSummary,
          comment: input.comment,
          href: detailHref,
        },
        idempotencyKey: `approval-approve-${request.id}:email`,
      });

      triggerOutboxDispatch();
    }

    await logAuditEvent({
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "approval.approved",
      resourceType: request.request_type,
      resourceId: request.id,
      metadata: {
        stepId: input.stepId,
        comment: input.comment,
        hrOverride: input.hrOverride ?? false,
      },
    });

    if (request.request_type === "leave" && sourceId) {
      const { emitLeaveWebhook } = await import("@/lib/integrations/webhooks/emit");
      await emitLeaveWebhook(
        input.organizationId,
        "leave.approved",
        { requestId: sourceId, employeeId: request.requester_employee_id },
        `leave-approved:${sourceId}`,
      );
    }

    revalidateAllApprovalCaches(sourceId, request.request_type);
    return;
  }

  // Handle Rejection: prefer atomic RPC, fall back to Compare-And-Swap updates
  const rejectRpc = await callAtomicRpc<unknown>("act_on_approval_atomic", {
    p_organization_id: input.organizationId,
    p_step_id: input.stepId,
    p_actor_employee_id: input.actorEmployeeId,
    p_event: "reject",
    p_comment: input.comment ?? null,
    p_hr_override: Boolean(input.hrOverride),
    p_now: now,
  });
  const rejectedByRpc = rejectRpc.handled && Boolean(rejectRpc.data);

  if (!rejectedByRpc) {
    const { data: claimedStep, error: updateStepError } = await supabase
      .from("approval_steps")
      .update({
        status: "rejected",
        acted_at: now,
        comment: input.comment ?? null,
      })
      .eq("id", input.stepId)
      .eq("organization_id", input.organizationId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (updateStepError) throw new Error(updateStepError.message);
    if (!claimedStep) {
      throw new Error("This approval step has already been actioned.");
    }

    await supabase
      .from("approval_steps")
      .update({
        status: "cancelled",
        acted_at: now,
        comment: "Cancelled due to rejection in prior approval step.",
      })
      .eq("approval_request_id", request.id)
      .eq("organization_id", input.organizationId)
      .gt("step_order", step.step_order);

    const { data: claimedRequest, error: updateRequestError } = await supabase
      .from("approval_requests")
      .update({
        status: "rejected",
        resolved_at: now,
      })
      .eq("id", request.id)
      .eq("organization_id", input.organizationId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (updateRequestError) throw new Error(updateRequestError.message);
    if (!claimedRequest) {
      throw new Error("This approval request has already been resolved.");
    }

    if (sourceTable && sourceId) {
      const { error: sourceError } = await supabase
        .from(sourceTable)
        .update({ status: "rejected" })
        .eq("id", sourceId)
        .eq("organization_id", input.organizationId)
        .in("status", ["pending", "draft"]);

      if (sourceError) throw new Error(sourceError.message);
    }
  }

  if (sourceTable === "leave_requests" && sourceId) {
    const { restoreReplacementCredits } = await import(
      "@/lib/leave/replacement-credit"
    );
    await restoreReplacementCredits({
      organizationId: input.organizationId,
      leaveRequestId: sourceId,
      actorUserId: input.actorUserId,
      client: supabase,
    });
  }

  const requesterUserId = await resolveUserIdForEmployee(
    input.organizationId,
    request.requester_employee_id,
    supabase,
  );

  const detailHref =
    sourceId && request.request_type
      ? employeeRequestDetailHref(request.request_type, sourceId)
      : null;

  const requestSummary = summarizeApprovalPayload(request.request_type, request.payload);

  await queueNotification({
    organizationId: input.organizationId,
    recipientUserId: requesterUserId,
    channel: "in_app",
    template: "approval.reject",
    payload: {
      requestId: request.id,
      requestType: request.request_type,
      status: "rejected",
      sourceId: sourceId ?? null,
      href: detailHref,
      requestSummary,
      comment: input.comment ?? null,
    },
    idempotencyKey: `approval-reject-${request.id}`,
  });

  if (requesterUserId) {
    const { data: requesterEmp } = await supabase
      .from("employees")
      .select("id, full_name, email")
      .eq("organization_id", input.organizationId)
      .eq("id", request.requester_employee_id)
      .maybeSingle();

    const requestTypeLabel = REQUEST_TYPE_LABELS[request.request_type] ?? "Request";

    await queueNotification({
      organizationId: input.organizationId,
      recipientUserId: requesterUserId,
      channel: "email",
      template: "approval.reject",
      payload: {
        employeeName: requesterEmp?.full_name ?? "Employee",
        recipientEmail: requesterEmp?.email,
        requestType: request.request_type,
        requestTypeLabel,
        requestSummary,
        comment: input.comment,
        href: detailHref,
      },
      idempotencyKey: `approval-reject-${request.id}:email`,
    });

    triggerOutboxDispatch();
  }

  await logAuditEvent({
    organizationId: input.organizationId,
    actorUserId: input.actorUserId,
    action: "approval.rejected",
    resourceType: request.request_type,
    resourceId: request.id,
    metadata: {
      stepId: input.stepId,
      comment: input.comment,
      hrOverride: input.hrOverride ?? false,
    },
  });

  if (request.request_type === "leave" && sourceId) {
    const { emitLeaveWebhook } = await import("@/lib/integrations/webhooks/emit");
    await emitLeaveWebhook(
      input.organizationId,
      "leave.rejected",
      { requestId: sourceId, employeeId: request.requester_employee_id },
      `leave-rejected:${sourceId}`,
    );
  }

  revalidateAllApprovalCaches(sourceId, request.request_type);
}

function revalidateAllApprovalCaches(sourceId?: string, requestType?: ApprovalRequestType): void {
  try {
    revalidatePath("/employee/dashboard");
    revalidatePath("/employee/leave");
    revalidatePath("/employee/claims");
    revalidatePath("/employee/overtime");
    revalidatePath("/employee/replacement-credit");
    revalidatePath("/employee/report-late");
    revalidatePath("/employee/manual-attendance");
    revalidatePath("/employee/forms");
    revalidatePath("/manager/approvals");
    revalidatePath("/manager/dashboard");
    revalidatePath("/hr/operations");
    if (sourceId && requestType) {
      const href = employeeRequestDetailHref(requestType, sourceId);
      if (href) {
        revalidatePath(href);
      }
    }
  } catch {
    // Graceful fallback if outside Next.js request context (e.g. tests)
  }
}

export async function submitSourceRecordForApproval(
  input: Omit<SubmitApprovalInput, "approverEmployeeId">,
): Promise<string> {
  return submitForApproval(input);
}

export async function saveApprovalWorkflow(config: ApprovalWorkflowConfig): Promise<string> {
  const admin = createAdminClient();

  const { data: existingWorkflow } = await admin
    .from("approval_workflows")
    .select("id")
    .eq("organization_id", config.organizationId)
    .eq("request_type", config.requestType)
    .maybeSingle();

  let workflowId = existingWorkflow?.id;

  if (workflowId) {
    const { error: updateError } = await admin
      .from("approval_workflows")
      .update({
        name: config.name,
        is_active: config.isActive,
        updated_at: new Date().toISOString(),
      })
      .eq("id", workflowId);

    if (updateError) throw new Error(updateError.message);
  } else {
    const { data: newWorkflow, error: insertError } = await admin
      .from("approval_workflows")
      .insert({
        organization_id: config.organizationId,
        request_type: config.requestType,
        name: config.name,
        is_active: config.isActive,
      })
      .select("id")
      .single();

    if (insertError || !newWorkflow) throw new Error(insertError?.message ?? "Failed to create workflow.");
    workflowId = newWorkflow.id;
  }

  // Replace workflow steps
  await admin
    .from("approval_workflow_steps")
    .delete()
    .eq("workflow_id", workflowId);

  if (config.steps && config.steps.length > 0) {
    const stepRows = config.steps.map((step, idx) => ({
      workflow_id: workflowId,
      organization_id: config.organizationId,
      step_order: step.stepOrder ?? idx + 1,
      step_label: step.stepLabel || `Step ${step.stepOrder ?? idx + 1}`,
      approver_type: step.approverType,
      specific_employee_id: step.specificEmployeeId ?? null,
      timeout_days: step.timeoutDays ?? null,
      escalation_action: step.escalationAction ?? "none",
      escalation_employee_id: step.escalationEmployeeId ?? null,
    }));

    const { error: stepsInsertError } = await admin
      .from("approval_workflow_steps")
      .insert(stepRows);

    if (stepsInsertError) throw new Error(stepsInsertError.message);
  }

  return workflowId;
}

export async function getApprovalWorkflow(
  organizationId: string,
  requestType: ApprovalRequestType,
): Promise<ApprovalWorkflowConfig | null> {
  const supabase = await createClient();

  const { data: workflow, error } = await supabase
    .from("approval_workflows")
    .select(`
      id,
      organization_id,
      request_type,
      name,
      is_active,
      approval_workflow_steps (
        id,
        step_order,
        step_label,
        approver_type,
        specific_employee_id,
        timeout_days,
        escalation_action,
        escalation_employee_id
      )
    `)
    .eq("organization_id", organizationId)
    .eq("request_type", requestType)
    .maybeSingle();

  if (error || !workflow) return null;

  const rawSteps = (workflow.approval_workflow_steps ?? []) as {
    step_order: number;
    step_label: string;
    approver_type: ApproverType;
    specific_employee_id: string | null;
    timeout_days: number | null;
    escalation_action: EscalationAction;
    escalation_employee_id: string | null;
  }[];

  rawSteps.sort((a, b) => a.step_order - b.step_order);

  return {
    id: workflow.id,
    organizationId: workflow.organization_id,
    requestType: workflow.request_type as ApprovalRequestType,
    name: workflow.name,
    isActive: workflow.is_active,
    steps: rawSteps.map((s) => ({
      stepOrder: s.step_order,
      stepLabel: s.step_label,
      approverType: s.approver_type,
      specificEmployeeId: s.specific_employee_id,
      timeoutDays: s.timeout_days,
      escalationAction: s.escalation_action,
      escalationEmployeeId: s.escalation_employee_id,
    })),
  };
}
