import { createAdminClient } from "@/lib/supabase/admin";
import { canAccessAnnouncementAttachment } from "@/lib/announcements/queries";
import { rolesCanAccessFolder } from "@/lib/hr/document-folder-access";
import { createClient } from "@/lib/supabase/server";

export const RECRUITMENT_FILE_CATEGORIES = new Set([
  "recruitment_offer",
  "recruitment_agreement",
  "recruitment_signed_offer",
  "letter_letterhead",
]);

async function resolveBranchAdminScopeIds(
  organizationId: string,
  userId: string,
): Promise<string[]> {
  const supabase = await createClient();
  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("id, employee_id")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!membership?.employee_id) return [];

  const { data: scoped } = await supabase
    .from("organization_membership_branches")
    .select("branch_id")
    .eq("membership_id", membership.id)
    .eq("organization_id", organizationId);

  const branchIds = (scoped ?? []).map((row) => row.branch_id);
  if (branchIds.length > 0) return branchIds;

  const { data: employee } = await supabase
    .from("employees")
    .select("branch_id")
    .eq("id", membership.employee_id)
    .maybeSingle();

  return employee?.branch_id ? [employee.branch_id] : [];
}

async function canDownloadAnnouncementFile(input: {
  roles: string[];
  employeeId: string | null;
  fileId: string;
  organizationId: string;
}): Promise<boolean> {
  if (!input.employeeId) return false;

  const supabase = await createClient();
  const { data: employee } = await supabase
    .from("employees")
    .select("branch_id, department_id")
    .eq("id", input.employeeId)
    .maybeSingle();

  return canAccessAnnouncementAttachment({
    organizationId: input.organizationId,
    fileId: input.fileId,
    viewer: {
      branchId: employee?.branch_id ?? null,
      departmentId: employee?.department_id ?? null,
      roles: input.roles,
    },
  });
}

export async function canDownloadFile(input: {
  roles: string[];
  employeeId: string | null;
  fileId: string;
  organizationId?: string;
  userId?: string;
  permissions?: string[];
}): Promise<boolean> {
  if (!input.organizationId) return false;

  const admin = createAdminClient();
  const { data: file } = await admin
    .from("file_objects")
    .select("id, deleted_at, category, organization_id")
    .eq("id", input.fileId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (!file || file.deleted_at) return false;
  if (file.organization_id !== input.organizationId) return false;

  if (file.category === "announcement-attachments") {
    if (input.roles.includes("hr_administrator")) return true;
    return canDownloadAnnouncementFile({
      roles: input.roles,
      employeeId: input.employeeId,
      fileId: input.fileId,
      organizationId: input.organizationId,
    });
  }

  if (RECRUITMENT_FILE_CATEGORIES.has(file.category)) {
    return (
      input.roles.includes("hr_administrator") ||
      input.roles.includes("organization_owner") ||
      (input.permissions ?? []).includes("recruiter")
    );
  }

  if (file.category === "policies") {
    return true;
  }

  if (file.category === "attendance-selfies") {
    if (
      input.roles.includes("hr_administrator") ||
      input.roles.includes("organization_owner") ||
      input.roles.includes("platform_administrator")
    ) {
      return true;
    }
    if (!input.employeeId) return false;
    const { data: attendance } = await admin
      .from("attendance_records")
      .select("employee_id")
      .eq("organization_id", input.organizationId)
      .eq("selfie_file_id", input.fileId)
      .maybeSingle();
    return attendance?.employee_id === input.employeeId;
  }

  if (file.category === "leave-attachments") {
    if (
      input.roles.includes("hr_administrator") ||
      input.roles.includes("platform_administrator") ||
      input.roles.includes("organization_owner")
    ) {
      return true;
    }
    if (!input.employeeId) return false;

    const supabase = await createClient();
    const { data: leaveReq } = await supabase
      .from("leave_requests")
      .select("id, employee_id, approval_request_id, employees(manager_employee_id)")
      .eq("organization_id", input.organizationId)
      .eq("attachment_file_id", input.fileId)
      .maybeSingle();

    if (!leaveReq) return false;

    if (leaveReq.employee_id === input.employeeId) return true;

    const requesterManagerId = (leaveReq.employees as { manager_employee_id?: string | null } | null)
      ?.manager_employee_id;
    if (input.roles.includes("manager") && requesterManagerId === input.employeeId) return true;

    if (leaveReq.approval_request_id) {
      const { data: step } = await supabase
        .from("approval_steps")
        .select("id")
        .eq("organization_id", input.organizationId)
        .eq("approval_request_id", leaveReq.approval_request_id)
        .eq("approver_employee_id", input.employeeId)
        .maybeSingle();

      if (step) return true;
    }

    return false;
  }

  if (file.category === "form-attachments") {
    if (input.roles.includes("hr_administrator") || input.roles.includes("organization_owner")) {
      return true;
    }
    if (!input.employeeId) return false;
    const { data: link } = await admin
      .from("form_submission_files")
      .select("form_submissions(employee_id, approval_request_id, employees(manager_employee_id))")
      .eq("organization_id", input.organizationId)
      .eq("file_id", input.fileId)
      .maybeSingle();
    const raw = link?.form_submissions as unknown;
    const submission = (Array.isArray(raw) ? raw[0] : raw) as {
      employee_id: string;
      approval_request_id: string | null;
      employees: { manager_employee_id: string | null } | { manager_employee_id: string | null }[] | null;
    } | null;
    if (!submission) return false;
    if (submission.employee_id === input.employeeId) return true;
    const requester = Array.isArray(submission.employees) ? submission.employees[0] : submission.employees;
    if (input.roles.includes("manager") && requester?.manager_employee_id === input.employeeId) return true;
    if (!submission.approval_request_id) return false;
    const { data: step } = await admin
      .from("approval_steps")
      .select("id")
      .eq("organization_id", input.organizationId)
      .eq("approval_request_id", submission.approval_request_id)
      .eq("approver_employee_id", input.employeeId)
      .limit(1)
      .maybeSingle();
    return Boolean(step);
  }

  if (file.category === "claims" || file.category === "claim-attachments") {
    if (
      input.roles.includes("hr_administrator") ||
      input.roles.includes("platform_administrator") ||
      input.roles.includes("organization_owner")
    ) {
      return true;
    }
    if (!input.employeeId) return false;

    const supabase = await createClient();
    let { data: claim } = await supabase
      .from("claims")
      .select("id, employee_id, approval_request_id, employees(manager_employee_id, branch_id)")
      .eq("organization_id", input.organizationId)
      .eq("receipt_file_id", input.fileId)
      .maybeSingle();

    if (!claim) {
      const { data: adminClaim } = await admin
        .from("claims")
        .select("id, employee_id, approval_request_id, employees(manager_employee_id, branch_id)")
        .eq("organization_id", input.organizationId)
        .eq("receipt_file_id", input.fileId)
        .maybeSingle();
      claim = adminClaim;
    }

    if (!claim) return false;

    if (claim.employee_id === input.employeeId) return true;

    const requesterManagerId = (
      claim.employees as { manager_employee_id?: string | null; branch_id?: string | null } | null
    )?.manager_employee_id;
    if (input.roles.includes("manager") && requesterManagerId === input.employeeId) return true;

    if (input.roles.includes("branch_admin") && input.userId) {
      const branchIds = await resolveBranchAdminScopeIds(input.organizationId, input.userId);
      const employeeBranch = (
        claim.employees as { manager_employee_id?: string | null; branch_id?: string | null } | null
      )?.branch_id;
      if (employeeBranch && branchIds.includes(employeeBranch)) return true;
    }

    if (claim.approval_request_id) {
      const { data: step } = await supabase
        .from("approval_steps")
        .select("id")
        .eq("organization_id", input.organizationId)
        .eq("approval_request_id", claim.approval_request_id)
        .eq("approver_employee_id", input.employeeId)
        .maybeSingle();

      if (step) return true;
    }

    return false;
  }

  const supabase = await createClient();
  const { data: link } = await supabase
    .from("employee_documents")
    .select("employee_id, document_folders(access_roles), employees(branch_id)")
    .eq("file_id", input.fileId)
    .maybeSingle();

  if (!link) return false;

  const folder = Array.isArray(link.document_folders)
    ? link.document_folders[0]
    : link.document_folders;
  const folderRoles = (folder as { access_roles?: string[] } | null)?.access_roles;

  if (!rolesCanAccessFolder(folderRoles, input.roles)) return false;

  if (input.roles.includes("hr_administrator")) return true;

  if (input.employeeId && link.employee_id === input.employeeId) return true;

  if (input.roles.includes("branch_admin") && input.userId) {
    const branchIds = await resolveBranchAdminScopeIds(input.organizationId, input.userId);
    const employeeBranch = (
      link.employees as { branch_id?: string | null } | null | undefined
    )?.branch_id;
    if (employeeBranch && branchIds.includes(employeeBranch)) return true;
  }

  if (!input.employeeId || !input.roles.includes("manager")) return false;

  const { data: report } = await supabase
    .from("employees")
    .select("id")
    .eq("id", link.employee_id)
    .eq("manager_employee_id", input.employeeId)
    .maybeSingle();

  return Boolean(report);
}
