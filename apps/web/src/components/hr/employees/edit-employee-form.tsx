"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  markEmployeeConfirmed,
  resendActivation,
  updateEmployeeFull,
  type EmployeeActionState,
} from "@/app/(hr)/hr/employees/actions";
import { DeleteEmployeeButton } from "@/components/hr/employees/delete-employee-button";
import {
  EmployeeFormBanner,
  EmployeeFormFooterNav,
  EmployeeFormPayrollSection,
  EmployeeFormRepeaterRow,
  EmployeeFormSectionHeader,
  EmployeeFormShell,
  EmployeeFormSubsection,
  EmployeeFormTabPanel,
  type EmployeeFormTabId,
} from "@/components/hr/employees/employee-form-shell";
import { EmployeeProfilePhotoField } from "@/components/hr/employees/employee-profile-photo-field";
import {
  HrCheckbox,
  HrField,
  HrFormMessage,
  HrGhostButton,
  HrSelect,
  HrTextInput,
} from "@/components/hr/employees/form-fields";
import { ChildReliefFields, MyStatutoryFields } from "@/components/hr/employees/my-statutory-fields";
import { AuEmployeeFields } from "@/components/hr/employees/au-employee-fields";
import { Label } from "@/components/ui/label";
import { currencySymbolLabel, type DisplayCurrency } from "@/lib/money";
import { AUSTRALIAN_STATE_VALUES } from "@hrms/validation";
import type { EmployeeDetail } from "@/lib/employees/queries";
import {
  MALAYSIAN_RACE_OPTIONS,
  MALAYSIAN_RELIGION_OPTIONS,
  MALAYSIAN_STATE_OPTIONS,
  showsMalaysianIdentityFields,
  withCurrentDemographicsOption,
} from "@/lib/employees/malaysia-demographics";
import { Button } from "@/components/ui/button";

const initialState: EmployeeActionState = {};
type Option = { id: string; name: string; branch_id?: string | null };

export function EditEmployeeForm({
  employee,
  branches,
  departments,
  positions = [],
  managers,
  shifts,
  payGroups,
  leaveTypes,
  banner,
  country = "MY",
  currency = "MYR",
  awardPacks = [],
}: {
  employee: EmployeeDetail;
  branches: Option[];
  departments: Option[];
  positions?: Array<{ id: string; title: string; department_id?: string | null }>;
  managers: Array<{ id: string; full_name: string; employee_number: string }>;
  shifts: Option[];
  payGroups: Option[];
  leaveTypes: Option[];
  banner?: string;
  country?: "MY" | "AU";
  currency?: DisplayCurrency;
  awardPacks?: Array<{ id: string; name: string }>;
}) {
  const isAu = country === "AU";
  const router = useRouter();
  const boundAction = useMemo(() => updateEmployeeFull.bind(null, employee.id), [employee.id]);
  const [state, formAction, pending] = useActionState(boundAction, initialState);
  const [tab, setTab] = useState<EmployeeFormTabId>("employment");
  const [resendState, setResendState] = useState<EmployeeActionState>({});
  const [resendPending, startResend] = useTransition();

  const spouse = employee.dependents.find((item) => item.dependentType === "spouse");
  const children = employee.dependents.filter((item) => item.dependentType === "child");
  const [childCount, setChildCount] = useState(Math.max(children.length, 0));
  const [emergencyCount, setEmergencyCount] = useState(Math.max(employee.emergencyContacts.length, 1));

  const [shiftId, setShiftId] = useState(employee.shiftId ?? "");
  const [branchId, setBranchId] = useState(employee.branchId ?? "");
  const [departmentId, setDepartmentId] = useState(employee.departmentId ?? "");
  const [managerEmployeeId, setManagerEmployeeId] = useState(employee.managerEmployeeId ?? "");
  const [payGroupId, setPayGroupId] = useState(employee.payGroupId ?? "");
  const [employmentType, setEmploymentType] = useState<string>(employee.employmentType ?? "full_time");

  const portalRole =
    employee.membership?.roles.find((role) =>
      ["employee", "manager", "hr_administrator"].includes(role),
    ) ?? "employee";
  const [currentPortalRole, setCurrentPortalRole] = useState(portalRole);

  const resolvedPositions = useMemo(() => {
    const list = [...positions];
    if (employee.positionId && !list.some((p) => p.id === employee.positionId)) {
      list.push({
        id: employee.positionId,
        title: employee.jobTitle ?? "Current Position",
        department_id: employee.departmentId,
      });
    }
    return list;
  }, [positions, employee.positionId, employee.jobTitle, employee.departmentId]);

  const initialPositionId = useMemo(() => {
    if (employee.positionId && resolvedPositions.some((p) => p.id === employee.positionId)) {
      return employee.positionId;
    }
    if (employee.jobTitle) {
      const normalized = employee.jobTitle.trim().toLowerCase();
      const match = resolvedPositions.find((p) => p.title.trim().toLowerCase() === normalized);
      if (match) return match.id;
    }
    return employee.positionId ?? "";
  }, [employee.positionId, employee.jobTitle, resolvedPositions]);

  const [positionId, setPositionId] = useState(initialPositionId);

  useEffect(() => {
    setShiftId(employee.shiftId ?? "");
  }, [employee.shiftId]);

  useEffect(() => {
    setBranchId(employee.branchId ?? "");
  }, [employee.branchId]);

  useEffect(() => {
    setDepartmentId(employee.departmentId ?? "");
  }, [employee.departmentId]);

  useEffect(() => {
    setPositionId(initialPositionId);
  }, [initialPositionId]);

  useEffect(() => {
    setManagerEmployeeId(employee.managerEmployeeId ?? "");
  }, [employee.managerEmployeeId]);

  useEffect(() => {
    setPayGroupId(employee.payGroupId ?? "");
  }, [employee.payGroupId]);

  useEffect(() => {
    setEmploymentType(employee.employmentType ?? "full_time");
  }, [employee.employmentType]);

  useEffect(() => {
    setCurrentPortalRole(portalRole);
  }, [portalRole]);

  useEffect(() => {
    if (state.success) {
      router.refresh();
    }
  }, [state.success, router]);

  const allowedLeaveSet = new Set(employee.allowedLeaveTypeIds);

  return (
    <div className="space-y-4">
      {banner ? <EmployeeFormBanner>{banner}</EmployeeFormBanner> : null}

      <EmployeeFormShell
        footer={
          <EmployeeFormFooterNav
            cancelHref="/hr/employees"
            onTabChange={setTab}
            pending={pending}
            tab={tab}
          />
        }
        formProps={{ action: formAction, encType: "multipart/form-data" }}
        onTabChange={setTab}
        tab={tab}
      >
        <EmployeeFormTabPanel activeTab={tab} tab="employment">
            <div className="grid gap-4 md:grid-cols-3">
              <HrField hint="Staff identifier" id="employeeNumber" label="Staff ID">
                <HrTextInput
                  defaultValue={employee.employeeNumber}
                  id="employeeNumber"
                  name="employeeNumber"
                />
              </HrField>
              <HrField id="joinDate" label="Join date">
                <HrTextInput
                  defaultValue={employee.joinDate}
                  id="joinDate"
                  name="joinDate"
                  required
                  type="date"
                />
              </HrField>
              <HrField id="employmentType" label="Emp. type">
                <HrSelect
                  id="employmentType"
                  name="employmentType"
                  onChange={(e) => setEmploymentType(e.target.value)}
                  value={employmentType}
                >
                  <option value="full_time">Full-time</option>
                  <option value="part_time">Part-time</option>
                  <option value="contract">Contract</option>
                  <option value="intern">Intern</option>
                </HrSelect>
              </HrField>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <HrField hint="Select from standardized positions catalog" id="positionId" label="Position / job title">
                {resolvedPositions.length > 0 ? (
                  <>
                    <HrSelect
                      id="positionId"
                      name="positionId"
                      onChange={(e) => setPositionId(e.target.value)}
                      value={positionId}
                    >
                      <option value="">
                        {employee.jobTitle && !positionId
                          ? `${employee.jobTitle} (Current - unlinked)`
                          : "-- Select position --"}
                      </option>
                      {resolvedPositions.map((pos) => (
                        <option key={pos.id} value={pos.id}>
                          {pos.title}
                        </option>
                      ))}
                    </HrSelect>
                    {employee.jobTitle && !positionId ? (
                      <input name="jobTitle" type="hidden" value={employee.jobTitle} />
                    ) : null}
                  </>
                ) : (
                  <HrTextInput defaultValue={employee.jobTitle ?? ""} id="jobTitle" name="jobTitle" placeholder="e.g. Software Engineer" />
                )}
              </HrField>
              <HrField id="portalRole" label="Portal role">
                <HrSelect
                  id="portalRole"
                  name="portalRole"
                  onChange={(e) => setCurrentPortalRole(e.target.value)}
                  value={currentPortalRole}
                >
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                  <option value="hr_administrator">HR Administrator</option>
                </HrSelect>
              </HrField>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <HrField id="branchId" label="Branch">
                <HrSelect
                  id="branchId"
                  name="branchId"
                  onChange={(e) => setBranchId(e.target.value)}
                  value={branchId}
                >
                  <option value="">-- Select --</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </HrSelect>
              </HrField>
              <HrField id="departmentId" label="Department">
                <HrSelect
                  id="departmentId"
                  name="departmentId"
                  onChange={(e) => setDepartmentId(e.target.value)}
                  value={departmentId}
                >
                  <option value="">-- Select --</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </HrSelect>
              </HrField>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <HrField
                hint="Assign staff to a group for scoped payrun generation."
                id="payGroupId"
                label="Pay group"
              >
                <HrSelect
                  id="payGroupId"
                  name="payGroupId"
                  onChange={(e) => setPayGroupId(e.target.value)}
                  value={payGroupId}
                >
                  <option value="">Default</option>
                  {payGroups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
                </HrSelect>
              </HrField>
              <HrField id="managerEmployeeId" label="Approving manager (PIC)">
                <HrSelect
                  id="managerEmployeeId"
                  name="managerEmployeeId"
                  onChange={(e) => setManagerEmployeeId(e.target.value)}
                  value={managerEmployeeId}
                >
                  <option value="">-- Direct reporting --</option>
                  {managers.map((manager) => (
                    <option key={manager.id} value={manager.id}>
                      {manager.full_name} ({manager.employee_number})
                    </option>
                  ))}
                </HrSelect>
              </HrField>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <HrField id="annualLeaveEntitlement" label="AL entitlement">
                <HrTextInput
                  defaultValue={String(employee.annualLeaveEntitlement)}
                  id="annualLeaveEntitlement"
                  name="annualLeaveEntitlement"
                  step="0.5"
                  type="number"
                />
              </HrField>
              <HrField id="annualLeaveCarryForward" label="Carry forward">
                <HrTextInput
                  defaultValue={String(employee.annualLeaveCarryForward)}
                  id="annualLeaveCarryForward"
                  name="annualLeaveCarryForward"
                  step="0.5"
                  type="number"
                />
              </HrField>
            </div>

            <HrField id="shiftId" label="Assign attendance shift">
              <HrSelect
                id="shiftId"
                name="shiftId"
                onChange={(e) => setShiftId(e.target.value)}
                value={shiftId}
              >
                <option value="">-- No shift assigned --</option>
                {shifts.map((shift) => (
                  <option key={shift.id} value={shift.id}>
                    {shift.name}
                  </option>
                ))}
              </HrSelect>
            </HrField>

            <div className="space-y-3">
              <Label className="text-sm font-medium">Allowed leave types</Label>
              <p className="text-xs text-muted-foreground">
                If none are selected, the employee can apply for all organization leave types.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {leaveTypes.map((leaveType) => (
                  <HrCheckbox
                    defaultChecked={
                      allowedLeaveSet.size === 0 ? true : allowedLeaveSet.has(leaveType.id)
                    }
                    id={`leave_${leaveType.id}`}
                    key={leaveType.id}
                    label={leaveType.name}
                    name="allowedLeaveTypeIds"
                    value={leaveType.id}
                  />
                ))}
                {leaveTypes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No leave types configured yet.</p>
                ) : null}
              </div>
            </div>

            <EmployeeFormSubsection title="Login access">
              <p className="text-sm text-muted-foreground">
                {employee.membership
                  ? `Linked account · roles: ${employee.membership.roles.join(", ") || "employee"}`
                  : "No login account linked yet."}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <HrGhostButton
                  disabled={resendPending}
                  onClick={() =>
                    startResend(async () => {
                      const result = await resendActivation(employee.id);
                      setResendState(result);
                    })
                  }
                  type="button"
                >
                  {resendPending ? "Sending…" : "Resend activation email"}
                </HrGhostButton>
                <DeleteEmployeeButton employeeId={employee.id} employeeName={employee.fullName} />
              </div>
              <HrFormMessage error={resendState.error} success={resendState.success} />
            </EmployeeFormSubsection>
        </EmployeeFormTabPanel>

        <EmployeeFormTabPanel activeTab={tab} tab="personal">
            <EmployeeProfilePhotoField
              email={employee.email}
              hasStoredPhoto={Boolean(employee.profile.profilePhotoPath)}
              name={employee.fullName}
              photoUrl={employee.profile.profilePhotoUrl}
            />
            <input
              name="profilePhotoPath"
              type="hidden"
              value={employee.profile.profilePhotoPath ?? ""}
            />

            <div className="grid gap-4 md:grid-cols-2">
              <HrField id="confirmationStatus" label="Status">
                <HrSelect
                  defaultValue={employee.confirmationStatus ?? "confirmed"}
                  id="confirmationStatus"
                  name="confirmationStatus"
                >
                  <option value="probation">Probation</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="contract">Contract</option>
                </HrSelect>
              </HrField>
              <HrField id="probationEndDate" label="Probation end date">
                <HrTextInput
                  defaultValue={employee.probationEndDate ?? ""}
                  id="probationEndDate"
                  name="probationEndDate"
                  type="date"
                />
              </HrField>
              <HrField id="fullName" label="Full name">
                <HrTextInput
                  defaultValue={employee.fullName}
                  id="fullName"
                  name="fullName"
                  required
                />
              </HrField>
            </div>
            {employee.confirmedOn ? (
              <p className="text-sm text-[var(--foreground-muted)]">
                Confirmed on {employee.confirmedOn}.{" "}
                <a
                  className="font-medium text-[var(--accent-primary)] underline"
                  href={`/hr/employees/${employee.id}/confirmation-letter`}
                >
                  Download confirmation letter
                </a>
              </p>
            ) : (
              <button
                className="text-sm font-medium text-[var(--accent-primary)] underline"
                onClick={() =>
                  startResend(async () => {
                    const result = await markEmployeeConfirmed(employee.id);
                    setResendState(result);
                    if (!result.error) router.refresh();
                  })
                }
                type="button"
              >
                Mark as confirmed
              </button>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <HrField id="email" label="Email">
                <HrTextInput
                  autoComplete="email"
                  defaultValue={employee.email}
                  id="email"
                  name="email"
                  required
                  type="email"
                />
              </HrField>
              {isAu ? null : (
                <HrField id="icNumber" label="NRIC no">
                  <HrTextInput
                    defaultValue={employee.profile.icNumber ?? ""}
                    id="icNumber"
                    name="icNumber"
                  />
                </HrField>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <HrField id="dateOfBirth" label="DOB">
                <HrTextInput
                  defaultValue={employee.profile.dateOfBirth ?? ""}
                  id="dateOfBirth"
                  name="dateOfBirth"
                  type="date"
                />
              </HrField>
              <HrField id="gender" label="Gender">
                <HrSelect defaultValue={employee.profile.gender ?? ""} id="gender" name="gender">
                  <option value="">-- Select --</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </HrSelect>
              </HrField>
              <HrField id="maritalStatus" label="Marital status">
                <HrSelect
                  defaultValue={employee.profile.maritalStatus ?? ""}
                  id="maritalStatus"
                  name="maritalStatus"
                >
                  <option value="">-- Select --</option>
                  <option value="single">Single</option>
                  <option value="married">Married</option>
                  <option value="divorced">Divorced</option>
                  <option value="widowed">Widowed</option>
                </HrSelect>
              </HrField>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {showsMalaysianIdentityFields(country) ? (
                <>
                  <HrField id="race" label="Race">
                    <HrSelect defaultValue={employee.profile.race ?? ""} id="race" name="race">
                      <option value="">-- Select --</option>
                      {withCurrentDemographicsOption(MALAYSIAN_RACE_OPTIONS, employee.profile.race).map(
                        (option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ),
                      )}
                    </HrSelect>
                  </HrField>
                  <HrField id="religion" label="Religion">
                    <HrSelect defaultValue={employee.profile.religion ?? ""} id="religion" name="religion">
                      <option value="">-- Select --</option>
                      {withCurrentDemographicsOption(
                        MALAYSIAN_RELIGION_OPTIONS,
                        employee.profile.religion,
                      ).map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </HrSelect>
                  </HrField>
                </>
              ) : null}
              <HrField id="phone" label="Mobile no">
                <HrTextInput defaultValue={employee.profile.phone ?? ""} id="phone" name="phone" />
              </HrField>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <HrField id="addressLine1" label="Address line 1">
                <HrTextInput
                  defaultValue={employee.profile.addressLine1 ?? ""}
                  id="addressLine1"
                  name="addressLine1"
                />
              </HrField>
              <HrField id="addressLine2" label="Address line 2">
                <HrTextInput
                  defaultValue={employee.profile.addressLine2 ?? ""}
                  id="addressLine2"
                  name="addressLine2"
                />
              </HrField>
              <HrField id="city" label="City">
                <HrTextInput defaultValue={employee.profile.city ?? ""} id="city" name="city" />
              </HrField>
              <HrField id="state" label="State">
                <HrSelect defaultValue={employee.profile.state ?? ""} id="state" name="state">
                  <option value="">-- Select --</option>
                  {withCurrentDemographicsOption(
                    isAu ? AUSTRALIAN_STATE_VALUES : MALAYSIAN_STATE_OPTIONS,
                    employee.profile.state,
                  ).map(
                    (option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ),
                  )}
                </HrSelect>
              </HrField>
              <HrField id="postcode" label="Postcode">
                <HrTextInput
                  defaultValue={employee.profile.postcode ?? ""}
                  id="postcode"
                  name="postcode"
                />
              </HrField>
              <HrField id="country" label="Country">
                <HrSelect
                  defaultValue={
                    isAu
                      ? employee.profile.country && employee.profile.country !== "MY"
                        ? employee.profile.country
                        : "AU"
                      : (employee.profile.country ?? "MY")
                  }
                  id="country"
                  name="country"
                >
                  {isAu ? <option value="AU">Australia</option> : <option value="MY">Malaysia</option>}
                  {employee.profile.country &&
                  employee.profile.country !== "MY" &&
                  employee.profile.country !== "AU" ? (
                    <option value={employee.profile.country}>{employee.profile.country}</option>
                  ) : null}
                </HrSelect>
              </HrField>
            </div>

            <EmployeeFormPayrollSection>
              <div className="grid gap-4 md:grid-cols-3">
                <HrField id="payBasis" label="Pay basis">
                  <HrSelect
                    defaultValue={employee.profile.payBasis ?? "monthly"}
                    id="payBasis"
                    name="payBasis"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="daily">Daily</option>
                    <option value="hourly">Hourly</option>
                  </HrSelect>
                </HrField>
                <HrField id="workingDaysPerMonth" label="Working days/mo">
                  <HrTextInput
                    defaultValue={String(employee.profile.workingDaysPerMonth ?? 21)}
                    id="workingDaysPerMonth"
                    name="workingDaysPerMonth"
                    type="number"
                  />
                </HrField>
                <HrField id="basicSalary" label={`Basic salary (${currencySymbolLabel(currency)})`}>
                  <HrTextInput
                    defaultValue={
                      employee.profile.basicSalary ? String(employee.profile.basicSalary) : ""
                    }
                    id="basicSalary"
                    name="basicSalary"
                    placeholder="0.00"
                  />
                </HrField>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <HrField id="bankName" label="Bank name">
                  <HrTextInput
                    defaultValue={employee.profile.bankName ?? ""}
                    id="bankName"
                    name="bankName"
                  />
                </HrField>
                {isAu ? null : (
                  <>
                    <HrField id="bankAccountNumber" label="Bank account no">
                      <HrTextInput
                        defaultValue={employee.profile.bankAccountNumber ?? ""}
                        id="bankAccountNumber"
                        name="bankAccountNumber"
                      />
                    </HrField>
                    <HrField id="epfNumber" label="EPF no">
                      <HrTextInput
                        defaultValue={employee.profile.epfNumber ?? ""}
                        id="epfNumber"
                        name="epfNumber"
                      />
                    </HrField>
                    <HrField id="socsoNumber" label="SOCSO no">
                      <HrTextInput
                        defaultValue={employee.profile.socsoNumber ?? ""}
                        id="socsoNumber"
                        name="socsoNumber"
                      />
                    </HrField>
                    <HrField hint="Used on the PERKESO file for foreign workers when issued." id="sswNumber" label="SSW no">
                      <HrTextInput
                        defaultValue={employee.profile.sswNumber ?? ""}
                        id="sswNumber"
                        name="sswNumber"
                      />
                    </HrField>
                    <HrField id="taxNumber" label="Tax no">
                      <HrTextInput
                        defaultValue={employee.profile.taxNumber ?? ""}
                        id="taxNumber"
                        name="taxNumber"
                      />
                    </HrField>
                  </>
                )}
              </div>
              {isAu ? null : (
                <MyStatutoryFields
                  values={{
                    citizenship: employee.profile.citizenship,
                    taxResident: employee.profile.taxResident,
                    isDisabled: employee.profile.isDisabled,
                    passportNumber: employee.profile.passportNumber,
                    passportCountry: employee.profile.passportCountry,
                    lastWorkingDate: employee.lastWorkingDate,
                    contractEndDate: employee.contractEndDate,
                    firstScheduleManualWorker: employee.profile.firstScheduleManualWorker,
                  }}
                />
              )}
              {isAu ? (
                <AuEmployeeFields
                  awardPacks={awardPacks}
                  values={{
                    employmentBasis: employee.profile.employmentBasis,
                    hourlyRate: employee.profile.hourlyRate,
                    awardPackId: employee.profile.awardPackId,
                    awardClassificationCode: employee.profile.awardClassificationCode,
                    taxNumber: employee.profile.taxNumber,
                    bsb: employee.profile.bsb,
                    bankAccountNumber: employee.profile.bankAccountNumber,
                    superFundName: employee.profile.superFundName,
                    superUsi: employee.profile.superUsi,
                    superMemberNumber: employee.profile.superMemberNumber,
                    taxFreeThreshold: employee.profile.taxFreeThreshold,
                    studyLoan: employee.profile.studyLoan,
                    paygScale: employee.profile.paygScale,
                    ordinaryHoursPerWeek: employee.profile.ordinaryHoursPerWeek,
                    isShiftworker: employee.profile.isShiftworker,
                    awardAllowanceCodes: employee.profile.awardAllowanceCodes,
                  }}
                />
              ) : null}
              <p className="text-sm text-muted-foreground">
                {isAu
                  ? "For allowances, use "
                  : "For EPF rates, allowances, and tax (TP1/TP3), use "}
                <span className="font-medium text-foreground">Payroll configuration</span> below — each
                section saves separately.
              </p>
            </EmployeeFormPayrollSection>
        </EmployeeFormTabPanel>

        <EmployeeFormTabPanel activeTab={tab} tab="family">
          <EmployeeFormSubsection title="Spouse information">
            <div className="grid gap-4 md:grid-cols-3">
                <HrField id="spouseName" label="Name">
                  <HrTextInput
                    defaultValue={spouse?.fullName ?? ""}
                    id="spouseName"
                    name="spouseName"
                  />
                </HrField>
                {showsMalaysianIdentityFields(country) ? (
                  <HrField id="spouseIc" label="IC no">
                    <HrTextInput
                      defaultValue={spouse?.icNumber ?? ""}
                      id="spouseIc"
                      name="spouseIc"
                    />
                  </HrField>
                ) : null}
                <HrField id="spouseWorking" label="Working?">
                  <HrSelect
                    defaultValue={
                      spouse?.isWorking === null || spouse?.isWorking === undefined
                        ? "no"
                        : spouse.isWorking
                          ? "yes"
                          : "no"
                    }
                    id="spouseWorking"
                    name="spouseWorking"
                  >
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                  </HrSelect>
                </HrField>
              </div>
          </EmployeeFormSubsection>

          <div className="space-y-3">
            <EmployeeFormSectionHeader
              action={
                <Button
                  onClick={() => setChildCount((count) => Math.min(count + 1, 5))}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  + Add child
                </Button>
              }
              title="Children details"
            />
            {Array.from({ length: childCount }).map((_, index) => {
              const child = children[index];
              return (
                <EmployeeFormRepeaterRow
                  key={`child_${index}`}
                  onRemove={() => setChildCount((count) => Math.max(0, count - 1))}
                  removeLabel="Remove child"
                >
                    <HrField id={`childName_${index}`} label="Name">
                      <HrTextInput
                        defaultValue={child?.fullName ?? ""}
                        id={`childName_${index}`}
                        name={`childName_${index}`}
                      />
                    </HrField>
                    {showsMalaysianIdentityFields(country) ? (
                      <HrField id={`childIc_${index}`} label="IC no">
                        <HrTextInput
                          defaultValue={child?.icNumber ?? ""}
                          id={`childIc_${index}`}
                          name={`childIc_${index}`}
                        />
                      </HrField>
                    ) : null}
                    <HrField id={`childDob_${index}`} label="DOB">
                      <HrTextInput
                        defaultValue={child?.dateOfBirth ?? ""}
                        id={`childDob_${index}`}
                        name={`childDob_${index}`}
                        type="date"
                      />
                    </HrField>
                    {isAu ? null : (
                      <ChildReliefFields
                        index={index}
                        values={{
                          isDisabled: child?.isDisabled,
                          inHigherEducation: child?.inHigherEducation,
                        }}
                      />
                    )}
                </EmployeeFormRepeaterRow>
              );
            })}
            {childCount === 0 ? (
              <p className="text-sm text-muted-foreground">No children added yet.</p>
            ) : null}
          </div>
        </EmployeeFormTabPanel>

        <EmployeeFormTabPanel activeTab={tab} tab="emergency">
          <EmployeeFormSectionHeader
            action={
              <Button
                onClick={() => setEmergencyCount((count) => Math.min(count + 1, 5))}
                size="sm"
                type="button"
                variant="outline"
              >
                + Add contact
              </Button>
            }
            title="Emergency contacts"
          />
          {Array.from({ length: emergencyCount }).map((_, index) => {
            const contact = employee.emergencyContacts[index];
            return (
              <EmployeeFormRepeaterRow
                key={`emergency_${index}`}
                onRemove={() => setEmergencyCount((count) => Math.max(1, count - 1))}
                removeLabel="Remove contact"
              >
                  <HrField id={`emergencyName_${index}`} label="Name">
                    <HrTextInput
                      defaultValue={contact?.name ?? ""}
                      id={`emergencyName_${index}`}
                      name={`emergencyName_${index}`}
                    />
                  </HrField>
                  <HrField id={`emergencyRelationship_${index}`} label="Relationship">
                    <HrTextInput
                      defaultValue={contact?.relationship ?? ""}
                      id={`emergencyRelationship_${index}`}
                      name={`emergencyRelationship_${index}`}
                    />
                  </HrField>
                  <HrField id={`emergencyPhone_${index}`} label="Phone">
                    <HrTextInput
                      defaultValue={contact?.phone ?? ""}
                      id={`emergencyPhone_${index}`}
                      name={`emergencyPhone_${index}`}
                    />
                  </HrField>
              </EmployeeFormRepeaterRow>
            );
          })}
        </EmployeeFormTabPanel>

        <HrFormMessage error={state.error} success={state.success} />
      </EmployeeFormShell>
    </div>
  );
}
