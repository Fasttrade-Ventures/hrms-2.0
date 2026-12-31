import { createAdminClient } from "@/lib/supabase/admin";
import { documentTypesMatch, resolveDocumentCompliance } from "@/lib/hr/document-compliance";
import { queueDocumentComplianceNotice } from "@/lib/hr/document-notification-queue";
import { requireOrganizationId } from "@/lib/auth/organization-context";


/**
 * Employees trigger this by uploading their own documents, so it must not call anything that
 * requires an HR role: the redirect would surface as an upload error after the file was saved.
 */
export async function queueDocumentComplianceNotifications(input: {
  employeeId: string;
  documentType: string;
}): Promise<void> {
  const organizationId = await requireOrganizationId();
  const admin = createAdminClient();

  const [employeeResult, requiredResult, documentsResult] = await Promise.all([
    admin
      .from("employees")
      .select("full_name, email")
      .eq("organization_id", organizationId)
      .eq("id", input.employeeId)
      .eq("status", "active")
      .maybeSingle(),
    admin
      .from("required_documents")
      .select("name, requires_expiry, warning_days")
      .eq("organization_id", organizationId)
      .eq("is_active", true),
    admin
      .from("employee_documents")
      .select("document_type, expires_at, file_objects(deleted_at)")
      .eq("organization_id", organizationId)
      .eq("employee_id", input.employeeId)
      .order("created_at", { ascending: false }),
  ]);

  if (employeeResult.error) throw new Error(employeeResult.error.message);
  if (requiredResult.error) throw new Error(requiredResult.error.message);
  if (documentsResult.error) throw new Error(documentsResult.error.message);

  const employee = employeeResult.data;
  const required = (requiredResult.data ?? []).find((row) =>
    documentTypesMatch(row.name, input.documentType),
  );
  if (!employee || !required) return;

  const latest = (documentsResult.data ?? []).find((row) => {
    const file = Array.isArray(row.file_objects) ? row.file_objects[0] : row.file_objects;
    return !file?.deleted_at && documentTypesMatch(row.document_type, required.name);
  });
  const expiresAt: string | null = latest?.expires_at ?? null;
  const status = resolveDocumentCompliance({
    required: { requiresExpiry: required.requires_expiry, warningDays: required.warning_days },
    document: latest ? { expiresAt } : null,
    today: new Date().toISOString().slice(0, 10),
  });
  if (status !== "missing" && status !== "expired" && status !== "expiring") return;

  const { data: employeeMembership } = await admin
    .from("organization_memberships")
    .select("user_id")
    .eq("organization_id", organizationId)
    .eq("employee_id", input.employeeId)
    .maybeSingle();

  const { data: hrAdmins } = await admin
    .from("organization_memberships")
    .select("user_id")
    .eq("organization_id", organizationId)
    .contains("roles", ["hr_administrator"]);

  const statusLabel =
    status === "expiring" ? "expiring soon" : status === "expired" ? "expired" : "missing";

  const payload = {
    employeeName: employee.full_name ?? "Employee",
    documentType: input.documentType,
    status,
    expiresAt,
    subject: `Action needed: ${input.documentType} is ${statusLabel}`,
    href:
      status === "missing" || status === "expired"
        ? "/employee/documents"
        : "/hr/documents/compliance",
  };

  if (employeeMembership?.user_id) {
    await queueDocumentComplianceNotice({
      organizationId,
      recipientUserId: employeeMembership.user_id,
      audience: "employee",
      channels: cell.status === "missing" ? ["in_app"] : ["email", "in_app"],
      payload: {
        ...payload,
        subject: `Action needed: ${input.documentType} is ${statusLabel}`,
      },
      idempotencyKey: `doc-compliance-employee:${input.employeeId}:${input.documentType}:${status}`,
    });
  }

  for (const hrAdmin of hrAdmins ?? []) {
    await queueDocumentComplianceNotice({
      organizationId,
      recipientUserId: hrAdmin.user_id,
      audience: "hr",
      payload: {
        ...payload,
        subject: `${employee.full_name ?? "Employee"} — ${input.documentType} is ${statusLabel}`,
        href: `/hr/documents/library?employeeId=${input.employeeId}&documentType=${encodeURIComponent(input.documentType)}`,
      },
      idempotencyKey: `doc-compliance-hr:${hrAdmin.user_id}:${input.employeeId}:${input.documentType}:${status}`,
    });
  }
}
