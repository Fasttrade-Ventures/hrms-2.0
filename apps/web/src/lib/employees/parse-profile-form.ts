import { auEmployeeSchema, createEmployeeSchema, type CreateEmployeeInput } from "@hrms/validation";

import type { OrganizationCountry } from "@hrms/domain";

function readOptionalUuid(formData: FormData, name: string): string | null {
  const value = String(formData.get(name) ?? "").trim();
  return value ? value : null;
}

function readCheckbox(formData: FormData, name: string): boolean {
  return formData.get(name) === "on" || formData.get(name) === "true";
}

function emptyToNull(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return text ? text : null;
}

const AU_FIELD_ERRORS: Record<string, string> = {
  employmentBasis: "Choose an employment basis (full-time, part-time or casual).",
  hourlyRate: "Enter an hourly rate greater than zero.",
  taxNumber: "Tax File Number must be 8 or 9 digits.",
  bsb: "BSB must be 6 digits.",
  bankAccountNumber: "Enter the bank account number (up to 20 characters).",
  superFundName: "Enter the super fund name.",
  superUsi: "Enter the super fund USI.",
  superMemberNumber: "Enter the super member number.",
  paygScale: "Choose a PAYG withholding scale.",
};

function australianFieldError(field: PropertyKey | undefined): string {
  return (typeof field === "string" && AU_FIELD_ERRORS[field]) || "Invalid Australian employee details.";
}

export function parseEmployeeProfileFormData(
  formData: FormData,
  country: OrganizationCountry = "MY",
): {
  success: true;
  data: CreateEmployeeInput;
} | {
  success: false;
  error: string;
} {
  const emergencyContacts = [0, 1, 2, 3, 4]
    .map((index) => {
      const name = String(formData.get(`emergencyName_${index}`) ?? "").trim();
      const phone = String(formData.get(`emergencyPhone_${index}`) ?? "").trim();
      const relationship = String(formData.get(`emergencyRelationship_${index}`) ?? "").trim();
      if (!name && !phone) return null;
      return { name, phone, relationship: relationship || undefined };
    })
    .filter(Boolean) as Array<{ name: string; phone: string; relationship?: string }>;

  const dependents: CreateEmployeeInput["dependents"] = [];
  const spouseName = String(formData.get("spouseName") ?? "").trim();
  const spouseWorkingRaw = String(formData.get("spouseWorking") ?? "");
  const spouseWorking = spouseWorkingRaw === "yes";
  if (spouseWorking && !spouseName) {
    return {
      success: false,
      error: "Enter the spouse name before saving spouse working as Yes.",
    };
  }
  if (spouseName) {
    dependents.push({
      dependentType: "spouse",
      fullName: spouseName,
      icNumber: String(formData.get("spouseIc") ?? "").trim() || null,
      isWorking: spouseWorking,
      dateOfBirth: null,
    });
  }

  for (let index = 0; index < 5; index += 1) {
    const fullName = String(formData.get(`childName_${index}`) ?? "").trim();
    if (!fullName) continue;
    dependents.push({
      dependentType: "child",
      fullName,
      icNumber: String(formData.get(`childIc_${index}`) ?? "").trim() || null,
      isWorking: null,
      dateOfBirth: String(formData.get(`childDob_${index}`) ?? "").trim() || null,
      isDisabled: readCheckbox(formData, `childDisabled_${index}`),
      inHigherEducation: readCheckbox(formData, `childHigherEducation_${index}`),
    });
  }

  const allowedLeaveTypeIds = formData
    .getAll("allowedLeaveTypeIds")
    .map((value) => String(value))
    .filter(Boolean);

  const isAu = country === "AU";

  const parsed = createEmployeeSchema.safeParse({
    fullName: String(formData.get("fullName") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim(),
    employeeNumber: String(formData.get("employeeNumber") ?? "").trim() || undefined,
    branchId: readOptionalUuid(formData, "branchId"),
    departmentId: readOptionalUuid(formData, "departmentId"),
    managerEmployeeId: readOptionalUuid(formData, "managerEmployeeId"),
    payGroupId: readOptionalUuid(formData, "payGroupId"),
    shiftId: readOptionalUuid(formData, "shiftId"),
    joinDate: String(formData.get("joinDate") ?? "").trim(),
    employmentType: emptyToNull(formData.get("employmentType")),
    jobTitle: emptyToNull(formData.get("jobTitle")),
    positionId: readOptionalUuid(formData, "positionId"),
    confirmationStatus: emptyToNull(formData.get("confirmationStatus")),
    probationEndDate: emptyToNull(formData.get("probationEndDate")),
    confirmedOn: emptyToNull(formData.get("confirmedOn")),
    annualLeaveEntitlement: String(formData.get("annualLeaveEntitlement") ?? "").trim() || undefined,
    annualLeaveCarryForward: String(formData.get("annualLeaveCarryForward") ?? "").trim() || undefined,
    allowedLeaveTypeIds,
    portalRole: String(formData.get("portalRole") ?? "employee").trim() || "employee",
    sendActivationEmail: readCheckbox(formData, "sendActivationEmail"),
    phone: emptyToNull(formData.get("phone")),
    icNumber: isAu ? null : emptyToNull(formData.get("icNumber")),
    dateOfBirth: emptyToNull(formData.get("dateOfBirth")),
    gender: emptyToNull(formData.get("gender")),
    race: emptyToNull(formData.get("race")),
    religion: emptyToNull(formData.get("religion")),
    maritalStatus: emptyToNull(formData.get("maritalStatus")),
    addressLine1: emptyToNull(formData.get("addressLine1")),
    addressLine2: emptyToNull(formData.get("addressLine2")),
    city: emptyToNull(formData.get("city")),
    state: emptyToNull(formData.get("state")),
    postcode: emptyToNull(formData.get("postcode")),
    country: emptyToNull(formData.get("country")) ?? "MY",
    payBasis: emptyToNull(formData.get("payBasis")),
    workingDaysPerMonth: String(formData.get("workingDaysPerMonth") ?? "").trim() || undefined,
    basicSalary: String(formData.get("basicSalary") ?? "").trim() || undefined,
    bankName: emptyToNull(formData.get("bankName")),
    bankAccountNumber: emptyToNull(formData.get("bankAccountNumber")),
    epfNumber: isAu ? null : emptyToNull(formData.get("epfNumber")),
    socsoNumber: isAu ? null : emptyToNull(formData.get("socsoNumber")),
    sswNumber: isAu ? null : emptyToNull(formData.get("sswNumber")),
    taxNumber: emptyToNull(formData.get("taxNumber")),
    epfEmployeeRate: isAu ? undefined : String(formData.get("epfEmployeeRate") ?? "").trim() || undefined,
    epfEmployerRate: isAu ? undefined : String(formData.get("epfEmployerRate") ?? "").trim() || undefined,
    eisEligible: isAu ? undefined : readCheckbox(formData, "eisEligible"),
    citizenship: isAu ? undefined : emptyToNull(formData.get("citizenship")),
    taxResident: isAu || !formData.has("taxResidentField") ? undefined : readCheckbox(formData, "taxResident"),
    isDisabled: isAu || !formData.has("isDisabledField") ? undefined : readCheckbox(formData, "isDisabled"),
    passportNumber: isAu ? undefined : emptyToNull(formData.get("passportNumber")),
    passportCountry: isAu ? undefined : emptyToNull(formData.get("passportCountry")),
    lastWorkingDate: emptyToNull(formData.get("lastWorkingDate")),
    contractEndDate: isAu ? undefined : emptyToNull(formData.get("contractEndDate")),
    firstScheduleManualWorker:
      isAu || !formData.has("firstScheduleManualWorkerField")
        ? undefined
        : readCheckbox(formData, "firstScheduleManualWorker"),
    voluntaryEpfExtraRate: isAu
      ? undefined
      : String(formData.get("voluntaryEpfExtraRate") ?? "").trim() || undefined,
    ...(isAu
      ? {
          employmentBasis: emptyToNull(formData.get("employmentBasis")),
          hourlyRate: emptyToNull(formData.get("hourlyRate")),
          awardPackId: readOptionalUuid(formData, "awardPackId"),
          awardClassificationCode: emptyToNull(formData.get("awardClassificationCode")),
          bsb: emptyToNull(formData.get("bsb")),
          superFundName: emptyToNull(formData.get("superFundName")),
          superUsi: emptyToNull(formData.get("superUsi")),
          superMemberNumber: emptyToNull(formData.get("superMemberNumber")),
          taxFreeThreshold: readCheckbox(formData, "taxFreeThreshold"),
          studyLoan: readCheckbox(formData, "studyLoan"),
          paygScale: String(formData.get("paygScale") ?? "").trim() || undefined,
          ordinaryHoursPerWeek: emptyToNull(formData.get("ordinaryHoursPerWeek")),
          isShiftworker: readCheckbox(formData, "isShiftworker"),
          awardAllowanceCodes: emptyToNull(formData.get("awardAllowanceCodes")),
        }
      : {}),
    profilePhotoPath: emptyToNull(formData.get("profilePhotoPath")),
    removeProfilePhoto: readCheckbox(formData, "removeProfilePhoto"),
    dependents,
    emergencyContacts,
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid employee details." };
  }

  if (isAu) {
    const au = auEmployeeSchema.safeParse({
      employmentBasis: parsed.data.employmentBasis ?? undefined,
      hourlyRate: parsed.data.hourlyRate ?? undefined,
      taxNumber: parsed.data.taxNumber ?? undefined,
      bsb: parsed.data.bsb ?? undefined,
      bankAccountNumber: parsed.data.bankAccountNumber ?? undefined,
      superFundName: parsed.data.superFundName ?? undefined,
      superUsi: parsed.data.superUsi ?? undefined,
      superMemberNumber: parsed.data.superMemberNumber ?? undefined,
      taxFreeThreshold: parsed.data.taxFreeThreshold ?? false,
      studyLoan: parsed.data.studyLoan ?? false,
      paygScale: parsed.data.paygScale ?? "standard",
    });
    if (!au.success) {
      return { success: false, error: australianFieldError(au.error.issues[0]?.path[0]) };
    }
    return {
      success: true,
      data: {
        ...parsed.data,
        ...au.data,
        taxFreeThreshold: au.data.taxFreeThreshold,
        studyLoan: au.data.studyLoan,
      },
    };
  }

  return { success: true, data: parsed.data };
}
