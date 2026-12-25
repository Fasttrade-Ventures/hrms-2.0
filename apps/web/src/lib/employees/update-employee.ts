import { inferCitizenshipFromIc } from "@hrms/domain";
import type { CreateEmployeeInput } from "@hrms/validation";

import { logEmployeeEvent } from "@/lib/audit/log-employee-event";
import { confirmedOnForStatus } from "@/lib/employees/probation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrganizationId } from "@/lib/auth/organization-context";


export async function updateEmployeeFullProfile(
  employeeId: string,
  input: CreateEmployeeInput,
  actorUserId: string,
): Promise<void> {
  const admin = createAdminClient();
  const organizationId = await requireOrganizationId();

  const { data: existingEmployee, error: existingError } = await admin
    .from("employees")
    .select("manager_employee_id, job_title, position_id, confirmed_on")
    .eq("id", employeeId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (existingError) throw new Error(existingError.message);

  const previousManagerId = existingEmployee?.manager_employee_id ?? null;
  const nextManagerId = input.managerEmployeeId ?? null;

  const positionId = input.positionId ?? existingEmployee?.position_id ?? null;
  let jobTitle = input.jobTitle ?? existingEmployee?.job_title ?? null;
  if (positionId) {
    const { data: pos } = await admin
      .from("positions")
      .select("title")
      .eq("id", positionId)
      .maybeSingle();
    if (pos?.title) jobTitle = pos.title;
  }

  const { error: employeeError } = await admin
    .from("employees")
    .update({
      full_name: input.fullName.trim(),
      email: input.email.trim().toLowerCase(),
      employee_number: input.employeeNumber?.trim() || undefined,
      branch_id: input.branchId ?? null,
      department_id: input.departmentId ?? null,
      manager_employee_id: nextManagerId,
      shift_id: input.shiftId ?? null,
      pay_group_id: input.payGroupId ?? null,
      employment_type: input.employmentType ?? null,
      job_title: jobTitle,
      position_id: positionId,
      confirmation_status: input.confirmationStatus ?? null,
      probation_end_date: input.probationEndDate ?? null,
      confirmed_on: confirmedOnForStatus(
        input.confirmationStatus,
        input.confirmedOn ?? existingEmployee?.confirmed_on ?? null,
        new Date().toISOString().slice(0, 10),
      ),
      annual_leave_entitlement: input.annualLeaveEntitlement ?? 14,
      annual_leave_carry_forward: input.annualLeaveCarryForward ?? 0,
      join_date: input.joinDate,
      last_working_date: input.lastWorkingDate ?? null,
      contract_end_date: input.contractEndDate ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", employeeId)
    .eq("organization_id", organizationId);

  if (employeeError) {
    throw new Error(employeeError.message);
  }

  if (previousManagerId !== nextManagerId && previousManagerId && nextManagerId) {
    const { reassignPendingApprovalsForManagerChange } = await import("@/lib/approvals/reassign");
    await reassignPendingApprovalsForManagerChange({
      organizationId,
      reportEmployeeId: employeeId,
      oldManagerEmployeeId: previousManagerId,
      newManagerEmployeeId: nextManagerId,
      actorUserId,
    });
  }

  if (nextManagerId) {
    const { ensureEmployeeHasManagerRole } = await import("@/lib/employees/ensure-manager-role");
    await ensureEmployeeHasManagerRole(admin, {
      organizationId,
      employeeId: nextManagerId,
    });
  }

  const { error: profileError } = await admin
    .from("employee_profiles")
    .update({
      phone: input.phone ?? null,
      ic_number: input.icNumber ?? null,
      date_of_birth: input.dateOfBirth ?? null,
      gender: input.gender ?? null,
      race: input.race ?? null,
      religion: input.religion ?? null,
      marital_status: input.maritalStatus ?? null,
      address_line1: input.addressLine1 ?? null,
      address_line2: input.addressLine2 ?? null,
      city: input.city ?? null,
      state: input.state ?? null,
      postcode: input.postcode ?? null,
      country: input.country ?? "MY",
      pay_basis: input.payBasis ?? "monthly",
      working_days_per_month: input.workingDaysPerMonth ?? 21,
      basic_salary: input.basicSalary ?? 0,
      bank_name: input.bankName ?? null,
      bank_account_number: input.bankAccountNumber ?? null,
      epf_number: input.epfNumber ?? null,
      socso_number: input.socsoNumber ?? null,
      ssw_number: input.sswNumber ?? null,
      tax_number: input.taxNumber ?? null,
      // EPF and EIS are edited on Payroll configuration. This form does not
      // send them, so a profile save must not reset a 12% rate back to 11%.
      ...(input.epfEmployeeRate != null ? { epf_employee_rate: input.epfEmployeeRate } : {}),
      ...(input.epfEmployerRate != null ? { epf_employer_rate: input.epfEmployerRate } : {}),
      ...(input.citizenship !== undefined
        ? { citizenship: input.citizenship ?? inferCitizenshipFromIc(input.icNumber) }
        : {}),
      ...(input.taxResident !== undefined ? { tax_resident: input.taxResident } : {}),
      ...(input.isDisabled !== undefined ? { is_disabled: input.isDisabled } : {}),
      ...(input.passportNumber !== undefined ? { passport_number: input.passportNumber } : {}),
      ...(input.passportCountry !== undefined
        ? { passport_country: input.passportCountry?.toUpperCase() ?? null }
        : {}),
      ...(input.firstScheduleManualWorker !== undefined
        ? { first_schedule_manual_worker: input.firstScheduleManualWorker }
        : {}),
      profile_photo_path: input.profilePhotoPath ?? null,
      employment_basis: input.employmentBasis ?? null,
      hourly_rate: input.hourlyRate ?? null,
      award_pack_id: input.awardPackId ?? null,
      award_classification_code: input.awardClassificationCode ?? null,
      bsb: input.bsb ?? null,
      super_fund_name: input.superFundName ?? null,
      super_usi: input.superUsi ?? null,
      super_member_number: input.superMemberNumber ?? null,
      tax_free_threshold: input.taxFreeThreshold ?? false,
      study_loan: input.studyLoan ?? false,
      payg_scale: input.paygScale ?? "standard",
      ordinary_hours_per_week: input.ordinaryHoursPerWeek ?? null,
      is_shiftworker: input.isShiftworker ?? false,
      award_allowance_codes: String(input.awardAllowanceCodes ?? "")
        .split(",")
        .map((code) => code.trim())
        .filter(Boolean),
    })
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId);

  if (profileError) {
    throw new Error(profileError.message);
  }

  await admin.from("employee_compensation").upsert(
    {
      employee_id: employeeId,
      organization_id: organizationId,
      pay_basis: input.payBasis ?? "monthly",
      basic_salary: input.basicSalary ?? 0,
      ...(input.voluntaryEpfExtraRate != null
        ? { voluntary_epf_extra_rate: input.voluntaryEpfExtraRate }
        : {}),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "employee_id" },
  );

  await admin.from("employee_dependents").delete().eq("employee_id", employeeId);
  if (input.dependents?.length) {
    const { error } = await admin.from("employee_dependents").insert(
      input.dependents.map((dependent) => ({
        organization_id: organizationId,
        employee_id: employeeId,
        dependent_type: dependent.dependentType,
        full_name: dependent.fullName,
        ic_number: dependent.icNumber ?? null,
        is_working: dependent.isWorking ?? null,
        date_of_birth: dependent.dateOfBirth ?? null,
        is_disabled: dependent.isDisabled ?? false,
        in_higher_education: dependent.inHigherEducation ?? false,
      })),
    );
    if (error) throw new Error(error.message);
  }

  const spouseDependent = input.dependents?.find((dependent) => dependent.dependentType === "spouse");
  const { syncSpouseWorkingToTaxProfile } = await import("@/lib/employees/sync-spouse-working");
  await syncSpouseWorkingToTaxProfile(
    admin,
    organizationId,
    employeeId,
    spouseDependent ? (spouseDependent.isWorking ?? null) : null,
  );

  await admin.from("employee_emergency_contacts").delete().eq("employee_id", employeeId);
  if (input.emergencyContacts?.length) {
    const { error } = await admin.from("employee_emergency_contacts").insert(
      input.emergencyContacts.map((contact) => ({
        organization_id: organizationId,
        employee_id: employeeId,
        name: contact.name,
        relationship: contact.relationship ?? null,
        phone: contact.phone,
      })),
    );
    if (error) throw new Error(error.message);
  }

  await admin.from("employee_allowed_leave_types").delete().eq("employee_id", employeeId);
  if (input.allowedLeaveTypeIds?.length) {
    const { error } = await admin.from("employee_allowed_leave_types").insert(
      input.allowedLeaveTypeIds.map((leaveTypeId) => ({
        organization_id: organizationId,
        employee_id: employeeId,
        leave_type_id: leaveTypeId,
      })),
    );
    if (error) throw new Error(error.message);
  }

  if (input.portalRole) {
    await admin
      .from("organization_memberships")
      .update({ roles: [input.portalRole] })
      .eq("employee_id", employeeId)
      .eq("organization_id", organizationId);
  }

  // Keep manager portal access for anyone who still has direct reports.
  const { count: reportCount } = await admin
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("manager_employee_id", employeeId);
  if ((reportCount ?? 0) > 0) {
    const { ensureEmployeeHasManagerRole } = await import("@/lib/employees/ensure-manager-role");
    await ensureEmployeeHasManagerRole(admin, { organizationId, employeeId });
  }

  await logEmployeeEvent({
    action: "employee.updated",
    actorUserId,
    organizationId,
    employeeId,
    metadata: { section: "full_profile" },
  });

  const { emitEmployeeWebhook } = await import("@/lib/integrations/webhooks/emit");
  await emitEmployeeWebhook(
    organizationId,
    "employee.updated",
    { employeeId },
    `employee-updated:${employeeId}:${Date.now()}`,
  );
}
