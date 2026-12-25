import { defaultAnnualLeaveDays, inferCitizenshipFromIc } from "@hrms/domain";
import type { CreateEmployeeInput } from "@hrms/validation";
import { sendEmployeeActivationEmail } from "@hrms/platform";

import { logEmployeeEvent } from "@/lib/audit/log-employee-event";
import { confirmedOnForStatus } from "@/lib/employees/probation";
import { seatLimitMessage } from "@/lib/employees/seat-limit";
import { createAdminClient } from "@/lib/supabase/admin";

import { getNextEmployeeNumber } from "./organization";
import { requireOrganizationIdForWrite } from "@/lib/auth/organization-context";
import { requireActiveSubscription } from "@/lib/billing/subscription-gate";

export type CreateEmployeeResult = {
  employeeId: string;
  employeeNumber: string;
  activationEmailSent: boolean;
  activationEmailError?: string;
};


async function getOrganizationName(admin: ReturnType<typeof createAdminClient>, organizationId: string) {
  const { data } = await admin.from("organizations").select("name").eq("id", organizationId).maybeSingle();
  return data?.name ?? "your organization";
}

export const DUPLICATE_EMPLOYEE_MESSAGE = "An employee with this email or employee number already exists.";

export type CreateEmployeeOptions = {
  /** Set by API-key callers, which have no login session to resolve the org from. */
  organizationId?: string;
  source?: "ui" | "api";
};

export async function createEmployeeRecord(
  input: CreateEmployeeInput,
  actorUserId: string | null,
  options: CreateEmployeeOptions = {},
): Promise<CreateEmployeeResult> {
  const admin = createAdminClient();
  let organizationId: string;
  if (options.organizationId) {
    organizationId = options.organizationId;
    await requireActiveSubscription(organizationId);
  } else {
    organizationId = await requireOrganizationIdForWrite();
  }
  const { count: activeCount } = await admin
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("status", "active");
  const { data: organization } = await admin
    .from("organizations")
    .select("licensed_headcount, country")
    .eq("id", organizationId)
    .maybeSingle();
  const seatError = seatLimitMessage(activeCount ?? 0, organization?.licensed_headcount ?? null);
  if (seatError) throw new Error(seatError);

  const employeeNumber = input.employeeNumber?.trim() || (await getNextEmployeeNumber(organizationId));
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  // Two plain queries instead of one `.or()` filter: a comma or bracket in the
  // employee number cannot break the filter, and two matching rows cannot make
  // the check fail silently.
  const email = input.email.trim().toLowerCase();
  const [byEmail, byNumber] = await Promise.all([
    admin.from("employees").select("id").eq("organization_id", organizationId).eq("email", email).limit(1),
    admin
      .from("employees")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("employee_number", employeeNumber)
      .limit(1),
  ]);

  if ((byEmail.data?.length ?? 0) > 0 || (byNumber.data?.length ?? 0) > 0) {
    throw new Error(DUPLICATE_EMPLOYEE_MESSAGE);
  }

  let jobTitle = input.jobTitle ?? null;
  if (input.positionId && !jobTitle) {
    const { data: pos } = await admin
      .from("positions")
      .select("title")
      .eq("id", input.positionId)
      .maybeSingle();
    if (pos?.title) jobTitle = pos.title;
  }

  const { data: employee, error: employeeError } = await admin
    .from("employees")
    .insert({
      organization_id: organizationId,
      employee_number: employeeNumber,
      full_name: input.fullName.trim(),
      email,
      branch_id: input.branchId ?? null,
      department_id: input.departmentId ?? null,
      manager_employee_id: input.managerEmployeeId ?? null,
      shift_id: input.shiftId ?? null,
      pay_group_id: input.payGroupId ?? null,
      employment_type: input.employmentType ?? null,
      job_title: jobTitle,
      position_id: input.positionId ?? null,
      confirmation_status: input.confirmationStatus ?? null,
      probation_end_date: input.probationEndDate ?? null,
      confirmed_on: confirmedOnForStatus(
        input.confirmationStatus,
        input.confirmedOn ?? null,
        new Date().toISOString().slice(0, 10),
      ),
      annual_leave_entitlement:
        input.annualLeaveEntitlement ??
        (organization?.country === "AU"
          ? input.employmentBasis === "casual"
            ? 0
            : defaultAnnualLeaveDays("AU")
          : 14),
      annual_leave_carry_forward: input.annualLeaveCarryForward ?? 0,
      status: "active",
      join_date: input.joinDate,
      contract_end_date: input.contractEndDate ?? null,
    })
    .select("id")
    .single();

  if (employeeError || !employee) {
    // 23505: another request created the same person between the check and the insert.
    if (employeeError?.code === "23505") throw new Error(DUPLICATE_EMPLOYEE_MESSAGE);
    throw new Error(employeeError?.message ?? "Failed to create employee.");
  }

  const { error: profileError } = await admin.from("employee_profiles").insert({
    employee_id: employee.id,
    organization_id: organizationId,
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
    epf_employee_rate: input.epfEmployeeRate ?? 11,
    epf_employer_rate: input.epfEmployerRate ?? 13,
    eis_eligible: input.eisEligible ?? true,
    citizenship: input.citizenship ?? inferCitizenshipFromIc(input.icNumber),
    tax_resident: input.taxResident ?? true,
    is_disabled: input.isDisabled ?? false,
    passport_number: input.passportNumber ?? null,
    passport_country: input.passportCountry?.toUpperCase() ?? null,
    first_schedule_manual_worker: input.firstScheduleManualWorker ?? false,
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
  });

  if (profileError) {
    await admin.from("employees").delete().eq("id", employee.id);
    throw new Error(profileError.message);
  }

  if (input.dependents?.length) {
    const { error: dependentsError } = await admin.from("employee_dependents").insert(
      input.dependents.map((dependent) => ({
        organization_id: organizationId,
        employee_id: employee.id,
        dependent_type: dependent.dependentType,
        full_name: dependent.fullName,
        ic_number: dependent.icNumber ?? null,
        is_working: dependent.isWorking ?? null,
        date_of_birth: dependent.dateOfBirth ?? null,
        is_disabled: dependent.isDisabled ?? false,
        in_higher_education: dependent.inHigherEducation ?? false,
      })),
    );

    if (dependentsError) {
      await admin.from("employees").delete().eq("id", employee.id);
      throw new Error(dependentsError.message);
    }
  }

  const spouseDependent = input.dependents?.find((dependent) => dependent.dependentType === "spouse");
  if (spouseDependent) {
    const { syncSpouseWorkingToTaxProfile } = await import("@/lib/employees/sync-spouse-working");
    await syncSpouseWorkingToTaxProfile(
      admin,
      organizationId,
      employee.id,
      spouseDependent.isWorking ?? null,
    );
  }

  if (input.emergencyContacts?.length) {
    const { error: emergencyError } = await admin.from("employee_emergency_contacts").insert(
      input.emergencyContacts.map((contact) => ({
        organization_id: organizationId,
        employee_id: employee.id,
        name: contact.name,
        relationship: contact.relationship ?? null,
        phone: contact.phone,
      })),
    );

    if (emergencyError) {
      await admin.from("employees").delete().eq("id", employee.id);
      throw new Error(emergencyError.message);
    }
  }

  if (input.allowedLeaveTypeIds?.length) {
    const { error: leaveAccessError } = await admin.from("employee_allowed_leave_types").insert(
      input.allowedLeaveTypeIds.map((leaveTypeId) => ({
        organization_id: organizationId,
        employee_id: employee.id,
        leave_type_id: leaveTypeId,
      })),
    );

    if (leaveAccessError) {
      await admin.from("employees").delete().eq("id", employee.id);
      throw new Error(leaveAccessError.message);
    }
  }

  let userId: string | null = null;
  let activationEmailSent = false;
  let activationEmailError: string | undefined;

  try {
    if (input.sendActivationEmail) {
      const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
        type: "invite",
        email: input.email.trim().toLowerCase(),
        options: {
          redirectTo: `${siteUrl}/auth/callback?next=/auth/activate`,
          data: { full_name: input.fullName.trim() },
        },
      });

      if (linkError || !linkData.user) {
        throw new Error(linkError?.message ?? "Failed to create login for employee.");
      }

      userId = linkData.user.id;

      const { error: membershipError } = await admin.from("organization_memberships").insert({
        organization_id: organizationId,
        user_id: userId,
        employee_id: employee.id,
        roles: [input.portalRole || "employee"],
        branch_id: input.branchId ?? null,
      });

      if (membershipError) {
        throw new Error(membershipError.message);
      }

      const organizationName = await getOrganizationName(admin, organizationId);
      const directConfirmLink = `${siteUrl}/auth/confirm?token_hash=${linkData.properties.hashed_token}&type=invite&next=/auth/activate`;

      console.log("\n=========================================");
      console.log("DEVELOPMENT ACTIVATION LINK FOR:", input.email.trim().toLowerCase());
      console.log(directConfirmLink);
      console.log("=========================================\n");

      const mailResult = await sendEmployeeActivationEmail({
            to: input.email.trim().toLowerCase(),
            fullName: input.fullName.trim(),
            organizationName,
            activationLink: directConfirmLink,
          });

      activationEmailSent = mailResult.sent;
      if (!mailResult.sent && "reason" in mailResult) {
        activationEmailError =
          mailResult.reason === "not_configured"
            ? "Email provider is not configured."
            : mailResult.detail ?? "Activation email failed.";
      }
    }
  } catch (error) {
    activationEmailError = error instanceof Error ? error.message : "Activation setup failed.";
  }

  if (input.managerEmployeeId) {
    const { ensureEmployeeHasManagerRole } = await import("@/lib/employees/ensure-manager-role");
    await ensureEmployeeHasManagerRole(admin, {
      organizationId,
      employeeId: input.managerEmployeeId,
    });
  }

  await logEmployeeEvent({
    action: "employee.created",
    actorUserId,
    organizationId,
    employeeId: employee.id,
    metadata: {
      employeeNumber,
      activationEmailSent,
      portalRole: input.portalRole,
      source: options.source ?? "ui",
    },
  });

  const { emitEmployeeWebhook } = await import("@/lib/integrations/webhooks/emit");
  await emitEmployeeWebhook(
    organizationId,
    "employee.created",
    { employeeId: employee.id, employeeNumber, email: input.email.trim().toLowerCase() },
    `employee-created:${employee.id}`,
  );

  return {
    employeeId: employee.id,
    employeeNumber,
    activationEmailSent,
    activationEmailError,
  };
}

export async function resendEmployeeActivationEmail(employeeId: string, actorUserId: string) {
  const admin = createAdminClient();
  const organizationId = await requireOrganizationIdForWrite();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  const { data: employee, error } = await admin
    .from("employees")
    .select("id, full_name, email, branch_id")
    .eq("organization_id", organizationId)
    .eq("id", employeeId)
    .maybeSingle();

  if (error || !employee) {
    throw new Error(error?.message ?? "Employee not found.");
  }

  const { data: existingMembership } = await admin
    .from("organization_memberships")
    .select("id, user_id")
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .maybeSingle();

  // If the user already exists in auth.users, generate a recovery link instead of invite link.
  // This avoids deleting the user record and violating audit_events immutability triggers.
  const linkType = existingMembership?.user_id ? "recovery" : "invite";

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: linkType as "invite",
    email: employee.email,
    options: {
      redirectTo: `${siteUrl}/auth/callback?next=/auth/activate`,
      data: { full_name: employee.full_name },
    },
  });

  if (linkError || !linkData.user) {
    return { sent: false, error: linkError?.message ?? "Failed to generate activation link." };
  }

  if (!existingMembership) {
    const { error: membershipError } = await admin.from("organization_memberships").insert({
      organization_id: organizationId,
      user_id: linkData.user.id,
      employee_id: employeeId,
      roles: ["employee"],
      branch_id: employee.branch_id,
    });

    if (membershipError) {
      return { sent: false, error: membershipError.message };
    }
  } else if (!existingMembership.user_id) {
    const { error: membershipUpdateError } = await admin
      .from("organization_memberships")
      .update({ user_id: linkData.user.id })
      .eq("id", existingMembership.id);

    if (membershipUpdateError) {
      return { sent: false, error: membershipUpdateError.message };
    }
  }

  const organizationName = await getOrganizationName(admin, organizationId);

  const directConfirmLink = `${siteUrl}/auth/confirm?token_hash=${linkData.properties.hashed_token}&type=${linkType}&next=/auth/activate`;

  console.log("\n=========================================");
  console.log("DEVELOPMENT RESENT ACTIVATION LINK FOR:", employee.email);
  console.log(directConfirmLink);
  console.log("=========================================\n");

  const mailResult = await sendEmployeeActivationEmail({
        to: employee.email,
        fullName: employee.full_name,
        organizationName,
        activationLink: directConfirmLink,
      });

  if (mailResult.sent) {
    await logEmployeeEvent({
      action: "employee.activation_resent",
      actorUserId,
      organizationId,
      employeeId,
    });
  }

  return {
    sent: mailResult.sent,
    error: mailResult.sent
      ? undefined
      : mailResult.reason === "not_configured"
        ? "Email provider is not configured."
        : mailResult.detail ?? "Failed to send email.",
  };
}
