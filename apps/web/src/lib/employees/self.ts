import { requireAuth } from "@/lib/auth/session";
import { getEmployeeProfilePhotoUrl } from "@/lib/employees/profile-photo";
import { lookupAwardPackName } from "@/lib/payroll/au/award-pay";
import { createClient } from "@/lib/supabase/server";

import type { EmployeeDetail } from "./queries";
import { requireOrganizationId } from "@/lib/auth/organization-context";


export async function getCurrentEmployeeDetail(): Promise<EmployeeDetail | null> {
  const session = await requireAuth();
  const organizationId = await requireOrganizationId();

  if (!session.membership.employeeId) {
    return null;
  }

  const supabase = await createClient();
  const employeeId = session.membership.employeeId;

  let { data: employee, error } = await supabase
    .from("employees")
    .select(
      `
      id,
      employee_number,
      full_name,
      email,
      status,
      join_date,
      branch_id,
      department_id,
      manager_employee_id,
      shift_id,
      pay_group_id,
      employment_type,
      job_title,
      position_id,
      confirmation_status,
      probation_end_date,
      confirmed_on,
      annual_leave_entitlement,
      annual_leave_carry_forward,
      branches(name),
      departments(name),
      positions(title),
      shifts(name),
      pay_groups(name),
      employee_profiles(
        phone,
        ic_number,
        date_of_birth,
        gender,
        race,
        religion,
        marital_status,
        address_line1,
        address_line2,
        city,
        state,
        postcode,
        country,
        pay_basis,
        working_days_per_month,
        bank_name,
        bank_account_number,
        epf_number,
        socso_number,
        tax_number,
        basic_salary,
        epf_employee_rate,
        epf_employer_rate,
        eis_eligible,
        profile_photo_path,
        employment_basis,
        hourly_rate,
        bsb,
        super_fund_name,
        super_usi,
        super_member_number,
        tax_free_threshold,
        study_loan,
        payg_scale,
        award_pack_id,
        award_classification_code
      ),
      employee_emergency_contacts(id, name, relationship, phone),
      employee_dependents(id, dependent_type, full_name, ic_number, is_working, date_of_birth),
      employee_allowed_leave_types(leave_type_id, leave_types(name)),
      employee_compensation(voluntary_epf_extra_rate),
      organization_memberships(user_id, roles)
    `,
    )
    .eq("organization_id", organizationId)
    .eq("id", employeeId)
    .maybeSingle();

  if (error && error.message.includes("employment_basis")) {
    const fallback = await supabase
      .from("employees")
      .select(
        `
        id,
        employee_number,
        full_name,
        email,
        status,
        join_date,
        branch_id,
        department_id,
        manager_employee_id,
        shift_id,
        pay_group_id,
        employment_type,
        job_title,
        position_id,
        confirmation_status,
        probation_end_date,
        confirmed_on,
        annual_leave_entitlement,
        annual_leave_carry_forward,
        branches(name),
        departments(name),
        positions(title),
        shifts(name),
        pay_groups(name),
        employee_profiles(
          phone,
          ic_number,
          date_of_birth,
          gender,
          race,
          religion,
          marital_status,
          address_line1,
          address_line2,
          city,
          state,
          postcode,
          country,
          pay_basis,
          working_days_per_month,
          bank_name,
          bank_account_number,
          epf_number,
          socso_number,
          tax_number,
          basic_salary,
          epf_employee_rate,
          epf_employer_rate,
          eis_eligible,
          profile_photo_path
        ),
        employee_emergency_contacts(id, name, relationship, phone),
        employee_dependents(id, dependent_type, full_name, ic_number, is_working, date_of_birth),
        employee_allowed_leave_types(leave_type_id, leave_types(name)),
        employee_compensation(voluntary_epf_extra_rate),
        organization_memberships(user_id, roles)
      `,
      )
      .eq("organization_id", organizationId)
      .eq("id", employeeId)
      .maybeSingle();
    employee = fallback.data as typeof employee;
    error = fallback.error;
  }

  if (error) {
    throw new Error(error.message);
  }

  if (!employee) {
    return null;
  }

  let managerName: string | null = null;

  if (employee.manager_employee_id) {
    const { data: manager } = await supabase
      .from("employees")
      .select("full_name")
      .eq("id", employee.manager_employee_id)
      .maybeSingle();

    managerName = manager?.full_name ?? null;
  }

  const profile = Array.isArray(employee.employee_profiles)
    ? employee.employee_profiles[0]
    : employee.employee_profiles;
  const compensation = Array.isArray(employee.employee_compensation)
    ? employee.employee_compensation[0]
    : employee.employee_compensation;
  const membership = Array.isArray(employee.organization_memberships)
    ? employee.organization_memberships[0]
    : employee.organization_memberships;
  const awardPackId = profile?.award_pack_id ?? null;
  const awardPackName = await lookupAwardPackName(supabase, awardPackId);

  return {
    id: employee.id,
    employeeNumber: employee.employee_number,
    fullName: employee.full_name,
    email: employee.email,
    status: employee.status,
    joinDate: employee.join_date,
    lastWorkingDate: null,
    contractEndDate: null,
    terminationKind: null,
    noticeMode: null,
    unusedLeaveDays: null,
    terminationIncludeBenefit: true,
    branchId: employee.branch_id,
    departmentId: employee.department_id,
    managerEmployeeId: employee.manager_employee_id,
    shiftId: employee.shift_id ?? null,
    payGroupId: employee.pay_group_id ?? null,
    employmentType: employee.employment_type ?? null,
    jobTitle: (employee.positions as { title?: string } | null)?.title ?? employee.job_title ?? null,
    positionId: employee.position_id ?? null,
    confirmationStatus: employee.confirmation_status ?? null,
    probationEndDate: employee.probation_end_date ?? null,
    confirmedOn: employee.confirmed_on ?? null,
    annualLeaveEntitlement: Number(employee.annual_leave_entitlement ?? 14),
    annualLeaveCarryForward: Number(employee.annual_leave_carry_forward ?? 0),
    allowedLeaveTypeIds: (employee.employee_allowed_leave_types ?? []).map(
      (row: { leave_type_id: string }) => row.leave_type_id,
    ),
    branchName: (employee.branches as { name?: string } | null)?.name ?? null,
    departmentName: (employee.departments as { name?: string } | null)?.name ?? null,
    managerName,
    shiftName: (employee.shifts as { name?: string } | null)?.name ?? null,
    payGroupName: (employee.pay_groups as { name?: string } | null)?.name ?? null,
    allowedLeaveTypeNames: (employee.employee_allowed_leave_types ?? [])
      .map((row: { leave_types?: { name?: string } | { name?: string }[] | null }) => {
        const leaveType = Array.isArray(row.leave_types) ? row.leave_types[0] : row.leave_types;
        return leaveType?.name ?? null;
      })
      .filter((name): name is string => Boolean(name)),
    profile: {
      phone: profile?.phone ?? null,
      icNumber: profile?.ic_number ?? null,
      dateOfBirth: profile?.date_of_birth ?? null,
      gender: profile?.gender ?? null,
      race: profile?.race ?? null,
      religion: profile?.religion ?? null,
      maritalStatus: profile?.marital_status ?? null,
      addressLine1: profile?.address_line1 ?? null,
      addressLine2: profile?.address_line2 ?? null,
      city: profile?.city ?? null,
      state: profile?.state ?? null,
      postcode: profile?.postcode ?? null,
      country: profile?.country ?? null,
      payBasis: profile?.pay_basis ?? null,
      workingDaysPerMonth: Number(profile?.working_days_per_month ?? 21),
      bankName: profile?.bank_name ?? null,
      bankAccountNumber: profile?.bank_account_number ?? null,
      epfNumber: profile?.epf_number ?? null,
      socsoNumber: profile?.socso_number ?? null,
      sswNumber: null,
      taxNumber: profile?.tax_number ?? null,
      basicSalary: Number(profile?.basic_salary ?? 0),
      epfEmployeeRate: Number(profile?.epf_employee_rate ?? 11),
      epfEmployerRate: Number(profile?.epf_employer_rate ?? 13),
      eisEligible: profile?.eis_eligible ?? true,
      citizenship: null,
      taxResident: true,
      isDisabled: false,
      passportNumber: null,
      passportCountry: null,
      firstScheduleManualWorker: false,
      voluntaryEpfExtraRate: Number(compensation?.voluntary_epf_extra_rate ?? 0),
      profilePhotoPath: profile?.profile_photo_path ?? null,
      profilePhotoUrl: getEmployeeProfilePhotoUrl(profile?.profile_photo_path ?? null),
      employmentBasis: profile?.employment_basis ?? null,
      hourlyRate: profile?.hourly_rate === null || profile?.hourly_rate === undefined ? null : Number(profile.hourly_rate),
      bsb: profile?.bsb ?? null,
      superFundName: profile?.super_fund_name ?? null,
      superUsi: profile?.super_usi ?? null,
      superMemberNumber: profile?.super_member_number ?? null,
      taxFreeThreshold: profile?.tax_free_threshold ?? false,
      studyLoan: profile?.study_loan ?? false,
      paygScale: profile?.payg_scale ?? "standard",
      ordinaryHoursPerWeek: null,
      isShiftworker: false,
      awardAllowanceCodes: "",
      awardPackId,
      awardPackName,
      awardClassificationCode: profile?.award_classification_code ?? null,
    },
    dependents: (employee.employee_dependents ?? []).map(
      (dependent: {
        id: string;
        dependent_type: "spouse" | "child";
        full_name: string;
        ic_number: string | null;
        is_working: boolean | null;
        date_of_birth: string | null;
      }) => ({
        id: dependent.id,
        dependentType: dependent.dependent_type,
        fullName: dependent.full_name,
        icNumber: dependent.ic_number,
        isWorking: dependent.is_working,
        dateOfBirth: dependent.date_of_birth,
        isDisabled: false,
        inHigherEducation: false,
      }),
    ),
    emergencyContacts: (employee.employee_emergency_contacts ?? []).map((contact) => ({
      id: contact.id,
      name: contact.name,
      relationship: contact.relationship,
      phone: contact.phone,
    })),
    membership: membership
      ? {
          userId: membership.user_id,
          roles: membership.roles ?? [],
        }
      : null,
  };
}

export function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function firstNameFromFullName(fullName?: string, email?: string): string {
  if (fullName?.trim()) {
    return fullName.trim().split(/\s+/)[0] ?? "there";
  }

  return email?.split("@")[0] ?? "there";
}
