import { logAuditEvent } from "@/lib/audit/log-event";
import { requireRole } from "@/lib/auth/session";
import {
  requireOrganizationId,
  requireOrganizationIdForWrite,
} from "@/lib/auth/organization-context";
import { resolveUserIdForEmployee } from "@/lib/approvals/service";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { queueNotification } from "@/lib/notifications/queue";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  CORRECTION_LABELS,
  isOpenCorrection,
  validateCorrectionRequest,
  validateReviewDecision,
  type CorrectionStatus,
  type CorrectionType,
} from "./profile-change-rules";

export type CorrectionRecord = {
  id: string;
  type: CorrectionType;
  typeLabel: string;
  currentValue: string;
  requestedValue: string;
  note: string;
  status: CorrectionStatus;
  reviewNote: string;
  createdAt: string;
  reviewedAt: string | null;
};

export type CorrectionQueueItem = CorrectionRecord & {
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUuid(id: string): string {
  if (!UUID_PATTERN.test(id)) throw new Error("Request not found.");
  return id;
}

function toRecord(row: {
  id: string;
  request_type: string;
  current_value: string | null;
  requested_value: string | null;
  note: string | null;
  status: string;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}): CorrectionRecord {
  const type = row.request_type as CorrectionType;
  return {
    id: row.id,
    type,
    typeLabel: CORRECTION_LABELS[type] ?? type,
    currentValue: row.current_value ?? "",
    requestedValue: row.requested_value ?? "",
    note: row.note ?? "",
    status: row.status as CorrectionStatus,
    reviewNote: row.review_note ?? "",
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  };
}

const RECORD_COLUMNS =
  "id, request_type, current_value, requested_value, note, status, review_note, created_at, reviewed_at";

// ---------- Staff ----------

export async function listOwnCorrections(): Promise<CorrectionRecord[]> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_profile_change_requests")
    .select(RECORD_COLUMNS)
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toRecord);
}

/** Read the value HR would be changing, on the server, so the client cannot fake it. */
async function currentValueFor(type: CorrectionType, employeeId: string, organizationId: string) {
  if (type === "other") return "";
  const admin = createAdminClient();

  if (type === "full_name") {
    const { data, error } = await admin
      .from("employees")
      .select("full_name")
      .eq("id", employeeId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data?.full_name ?? "";
  }

  const { data, error } = await admin
    .from("employee_profiles")
    .select("ic_number")
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.ic_number ?? "";
}

export async function submitCorrection(input: {
  type: string;
  requestedValue: string;
  note: string;
}): Promise<void> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const values = validateCorrectionRequest(input);
  const currentValue = await currentValueFor(
    input.type as CorrectionType,
    employeeId,
    organizationId,
  );
  const admin = createAdminClient();

  const { error } = await admin.from("employee_profile_change_requests").insert({
    organization_id: organizationId,
    employee_id: employeeId,
    request_type: input.type,
    current_value: currentValue,
    requested_value: values.requestedValue,
    note: values.note,
  });
  if (error) {
    if (error.code === "23505") {
      throw new Error(
        `You already have a pending ${CORRECTION_LABELS[input.type as CorrectionType]} request.`,
      );
    }
    throw new Error(error.message);
  }
}

export async function withdrawCorrection(id: string): Promise<void> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_profile_change_requests")
    .update({ status: "withdrawn", updated_at: new Date().toISOString() })
    .eq("id", requireUuid(id))
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .eq("status", "pending")
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Only a pending request can be withdrawn.");
}

// ---------- HR ----------

export async function listCorrectionsForHr(): Promise<{
  pending: CorrectionQueueItem[];
  decided: CorrectionQueueItem[];
}> {
  await requireRole("hr_administrator", "organization_owner");
  const organizationId = await requireOrganizationId();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("employee_profile_change_requests")
    .select(`${RECORD_COLUMNS}, employee_id, employees(full_name, employee_number)`)
    .eq("organization_id", organizationId)
    .in("status", ["pending", "approved", "rejected"])
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);

  const items: CorrectionQueueItem[] = (data ?? []).map((row) => {
    const employee = row.employees as unknown as {
      full_name: string;
      employee_number: string;
    } | null;
    return {
      ...toRecord(row),
      employeeId: row.employee_id,
      employeeName: employee?.full_name ?? "Former employee",
      employeeNumber: employee?.employee_number ?? "",
    };
  });

  return {
    pending: items.filter((item) => item.status === "pending"),
    decided: items.filter((item) => item.status !== "pending").slice(0, 30),
  };
}

async function applyCorrection(
  request: { type: CorrectionType; employee_id: string; requested_value: string },
  organizationId: string,
): Promise<void> {
  const admin = createAdminClient();
  const now = new Date().toISOString();

  if (request.type === "full_name") {
    const { data, error } = await admin
      .from("employees")
      .update({ full_name: request.requested_value, updated_at: now })
      .eq("id", request.employee_id)
      .eq("organization_id", organizationId)
      .select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("Employee record not found.");
  }

  if (request.type === "ic_number") {
    const { data, error } = await admin
      .from("employee_profiles")
      .update({ ic_number: request.requested_value, updated_at: now })
      .eq("employee_id", request.employee_id)
      .eq("organization_id", organizationId)
      .select("employee_id");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("Employee profile not found.");
  }
  // "other" changes are made by HR by hand. Approving it only closes the request.
}

export async function reviewCorrection(
  id: string,
  input: { decision: string; reviewNote: string },
): Promise<void> {
  const session = await requireRole("hr_administrator", "organization_owner");
  const organizationId = await requireOrganizationIdForWrite();
  const requestId = requireUuid(id);
  const values = validateReviewDecision(input);
  const admin = createAdminClient();

  const { data: request, error: readError } = await admin
    .from("employee_profile_change_requests")
    .select("id, request_type, employee_id, requested_value, status")
    .eq("id", requestId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!request) throw new Error("Request not found.");
  if (!isOpenCorrection(request.status)) throw new Error("This request has already been decided.");

  const reviewedAt = new Date().toISOString();
  // Claim the request first so two reviewers cannot both apply it.
  const { data: claimed, error: claimError } = await admin
    .from("employee_profile_change_requests")
    .update({
      status: values.decision,
      review_note: values.reviewNote,
      reviewed_by: session.user.id,
      reviewed_at: reviewedAt,
      updated_at: reviewedAt,
    })
    .eq("id", requestId)
    .eq("status", "pending")
    .select("id");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) throw new Error("This request has already been decided.");

  if (values.decision === "approved") {
    try {
      await applyCorrection(
        {
          type: request.request_type as CorrectionType,
          employee_id: request.employee_id,
          requested_value: request.requested_value,
        },
        organizationId,
      );
    } catch (error) {
      // Put the request back so HR can try again.
      await admin
        .from("employee_profile_change_requests")
        .update({ status: "pending", review_note: "", reviewed_by: null, reviewed_at: null })
        .eq("id", requestId);
      throw error;
    }
  }

  const label = CORRECTION_LABELS[request.request_type as CorrectionType];
  const approved = values.decision === "approved";
  const recipientUserId = await resolveUserIdForEmployee(
    organizationId,
    request.employee_id,
    admin,
  );
  await queueNotification({
    organizationId,
    recipientUserId,
    channel: "in_app",
    template: "announcement.new",
    payload: {
      title: approved ? `${label} correction approved` : `${label} correction not approved`,
      message:
        values.reviewNote ||
        (approved ? "HR has updated your record." : "HR has reviewed your request."),
      href: "/employee/profile/corrections",
    },
    idempotencyKey: `profile-correction:${requestId}:${values.decision}`,
  });

  await logAuditEvent({
    organizationId,
    actorUserId: session.user.id,
    action: `employee.profile_correction_${values.decision}`,
    resourceType: "employee_profile_change_request",
    resourceId: requestId,
    metadata: { type: request.request_type, employeeId: request.employee_id },
  });
}

/** Current name and IC for the signed-in employee, shown on the correction form. */
export async function ownCurrentValues(): Promise<{ fullName: string; icNumber: string }> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const [fullName, icNumber] = await Promise.all([
    currentValueFor("full_name", employeeId, organizationId),
    currentValueFor("ic_number", employeeId, organizationId),
  ]);
  return { fullName, icNumber };
}
