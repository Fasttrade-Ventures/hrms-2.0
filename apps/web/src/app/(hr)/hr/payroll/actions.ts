"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireRole, requireRoleOrPermission } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import { lockPayrun } from "@/lib/hr/payroll";
import {
  deleteRecurringAllowance,
  saveEmployeeYearEndBenefits,
  setYtdOpeningBalance,
  upsertEmployeeCompensation,
  upsertEmployeeTaxProfile,
  upsertRecurringAllowance,
  type EmployeeCompensation,
} from "@/lib/payroll/compensation";
import { getOrganizationDisplay } from "@/lib/organization-display";
import { bankExportOptionsFor } from "@/lib/payroll/export-options";
import { assertMalaysianOrganization } from "@/lib/payroll/exports/country-guard";
import { generateDraftPayrun } from "@/lib/payroll/generate";
import { approvePayrun, deletePayrun, submitPayrunForReview } from "@/lib/payroll/workflow";
import { loadAwardPack, loadPaygSchedule } from "@hrms/domain";
import { createPayrunSchema, createPayGroupSchema } from "@hrms/validation";

import { requireOrganizationIdForWrite } from "@/lib/auth/organization-context";
import { assertPackChecksum } from "@/lib/payroll/au/pack-checksum";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function claimsFromForm(formData: FormData, prefix: string): Record<string, number> {
  const claims: Record<string, number> = {};
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith(prefix)) continue;
    const amount = Number(value);
    if (Number.isFinite(amount) && amount > 0) claims[key.slice(prefix.length)] = amount;
  }
  return claims;
}

function schemeFromForm(formData: FormData): "rep" | "knowledge_worker" | "c_suite" | null {
  const value = String(formData.get("pcbSpecialScheme") ?? "");
  return value === "rep" || value === "knowledge_worker" || value === "c_suite" ? value : null;
}

export type HrActionState = {
  error?: string;
  success?: string;
  downloadHref?: string;
  downloadFileName?: string;
};

function exportReadyState(result: { downloadPath: string; fileName: string }): HrActionState {
  return {
    success: "Export file is ready.",
    downloadHref: result.downloadPath,
    downloadFileName: result.fileName,
  };
}

async function guardPayroll() {
  await requireModule("payroll");
  return requireRoleOrPermission(["hr_administrator"], ["payroll_processor"]);
}

async function guardPayrollApprover() {
  await requireModule("payroll");
  return requireRoleOrPermission(["hr_administrator", "director"], ["payroll_approver"]);
}

async function guardPayrollLocker() {
  await requireModule("payroll");
  return requireRole("hr_administrator");
}

function revalidateEmployee(employeeId: string) {
  revalidatePath(`/hr/employees/${employeeId}`);
  revalidatePath(`/hr/employees/${employeeId}/edit`);
}

function parsePcbAmount(raw: string): number {
  if (raw.trim() === "") {
    throw new Error("Enter a PCB amount or choose auto.");
  }
  const amount = Number(raw);
  if (!Number.isFinite(amount)) {
    throw new Error("Enter a valid PCB amount or choose auto.");
  }
  return amount;
}

export async function createPayrunAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const scope = String(formData.get("scope") ?? "org_wide");
  const payGroupIdRaw = String(formData.get("payGroupId") ?? "");

  const parsed = createPayrunSchema.safeParse({
    scope,
    payGroupId: payGroupIdRaw || undefined,
    payrunType: String(formData.get("payrunType") ?? "regular"),
    periodYear: Number(formData.get("periodYear")),
    periodMonth: Number(formData.get("periodMonth")),
    periodWeek: String(formData.get("periodWeek") ?? "").trim()
      ? Number(formData.get("periodWeek"))
      : undefined,
    earningPeriodStart: String(formData.get("earningPeriodStart") ?? ""),
    earningPeriodEnd: String(formData.get("earningPeriodEnd") ?? ""),
    payDate: String(formData.get("payDate") ?? ""),
  });

  if (!parsed.success) {
    return { error: "Please complete all required payrun fields." };
  }

  let payrunId: string;
  try {
    await guardPayroll();
    payrunId = await generateDraftPayrun(parsed.data);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to create payrun." };
  }

  revalidatePath("/hr/payroll");
  redirect(`/hr/payroll/${payrunId}`);
}

export async function updateEmployeeCompensationAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const employeeId = String(formData.get("employeeId") ?? "");
  if (!employeeId) return { error: "Missing employee." };

  const socsoOverride = String(formData.get("socsoCategoryOverride") ?? "");
  const hourlyRateRaw = String(formData.get("hourlyRate") ?? "");
  const dailyRateRaw = String(formData.get("dailyRate") ?? "");
  const otHourlyRateRaw = String(formData.get("otHourlyRate") ?? "");

  try {
    await guardPayroll();
    await upsertEmployeeCompensation(employeeId, {
      payBasis: String(formData.get("payBasis") ?? "monthly") as EmployeeCompensation["payBasis"],
      basicSalary: Number(formData.get("basicSalary") ?? 0),
      hourlyRate: hourlyRateRaw ? Number(hourlyRateRaw) : null,
      dailyRate: dailyRateRaw ? Number(dailyRateRaw) : null,
      otHourlyRate: otHourlyRateRaw ? Number(otHourlyRateRaw) : null,
      voluntaryEpfExtraRate: Number(formData.get("voluntaryEpfExtraRate") ?? 0),
      socsoCategoryOverride:
        socsoOverride === "cat1" || socsoOverride === "cat2" ? socsoOverride : null,
      epfEmployeeRate: Number(formData.get("epfEmployeeRate") ?? 11),
      epfEmployerRate: Number(formData.get("epfEmployerRate") ?? 13),
      eisEligible: formData.get("eisEligible") === "on",
      ...(formData.has("myStatutoryFlags")
        ? {
            lindungOptedOut: formData.get("lindungOptedOut") === "on",
            socsoFirstContributionAfter55: formData.get("socsoFirstContributionAfter55") === "on",
            domesticWorker: formData.get("domesticWorker") === "on",
          }
        : {}),
    });
    revalidateEmployee(employeeId);
    return { success: "Compensation saved." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to save compensation." };
  }
}

export async function upsertRecurringAllowanceAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const employeeId = String(formData.get("employeeId") ?? "");
  const componentId = String(formData.get("componentId") ?? "");
  if (!employeeId || !componentId) return { error: "Allowance type is required." };

  try {
    await guardPayroll();
    await upsertRecurringAllowance(employeeId, {
      componentId,
      amount: Number(formData.get("amount") ?? 0),
      effectiveFrom: String(formData.get("effectiveFrom") ?? ""),
      effectiveTo: String(formData.get("effectiveTo") ?? "") || null,
    });
    revalidateEmployee(employeeId);
    return { success: "Allowance added." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to add allowance." };
  }
}

export async function deleteRecurringAllowanceAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const allowanceId = String(formData.get("allowanceId") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "");
  if (!allowanceId) return { error: "Missing allowance." };

  try {
    await guardPayroll();
    await deleteRecurringAllowance(allowanceId);
    if (employeeId) revalidateEmployee(employeeId);
    return { success: "Allowance removed." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to remove allowance." };
  }
}

export async function updateEmployeeTaxProfileAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const employeeId = String(formData.get("employeeId") ?? "");
  if (!employeeId) return { error: "Missing employee." };

  const spouseWorkingRaw = String(formData.get("spouseWorking") ?? "");
  const saveYtd = formData.get("saveYtd") === "1";

  try {
    await guardPayroll();

    if (saveYtd) {
      const year = new Date().getFullYear();
      await setYtdOpeningBalance(employeeId, year, {
        gross: Number(formData.get("ytdGross") ?? 0),
        epf: Number(formData.get("ytdEpf") ?? 0),
        pcb: Number(formData.get("ytdPcb") ?? 0),
        socso: Number(formData.get("ytdSocso") ?? 0),
        eis: Number(formData.get("ytdEis") ?? 0),
        zakat: Number(formData.get("ytdZakat") ?? 0),
      });
      await saveEmployeeYearEndBenefits(employeeId, {
        bikAmount: Number(formData.get("bikAmount") ?? 0),
        livingAccommodation: Number(formData.get("livingAccommodation") ?? 0),
        esosBenefit: Number(formData.get("esosBenefit") ?? 0),
        taxBorneByEmployer: Number(formData.get("taxBorneByEmployer") ?? 0),
        tp3Claims: claimsFromForm(formData, "tp3_"),
      });
      revalidateEmployee(employeeId);
      return { success: "TP3 opening balances saved." };
    }

    await upsertEmployeeTaxProfile(employeeId, {
      maritalStatus: String(formData.get("maritalStatus") ?? "") || null,
      spouseWorking: spouseWorkingRaw === "yes" ? true : spouseWorkingRaw === "no" ? false : null,
      spouseDisabled: formData.get("spouseDisabled") === "on",
      zakatAnnual: Number(formData.get("zakatAnnual") ?? 0),
      zakatMonthly: Number(formData.get("zakatMonthly") ?? 0),
      otherReliefs: Number(formData.get("otherReliefs") ?? 0),
      tp1Claims: claimsFromForm(formData, "tp1_"),
      pcbSpecialScheme: schemeFromForm(formData),
    });
    revalidateEmployee(employeeId);
    return { success: "TP1 profile saved." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to save tax profile." };
  }
}

export async function submitPayrunAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const payrunId = String(formData.get("payrunId") ?? "");
  if (!payrunId) return { error: "Missing payrun." };

  try {
    const session = await guardPayroll();
    await submitPayrunForReview(payrunId, session.user.id);
    revalidatePath(`/hr/payroll/${payrunId}`);
    return { success: "Payrun submitted for review." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to submit payrun." };
  }
}

export async function approvePayrunAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const payrunId = String(formData.get("payrunId") ?? "");
  if (!payrunId) return { error: "Missing payrun." };

  try {
    const session = await guardPayrollApprover();
    await approvePayrun(payrunId, session.user.id);
    revalidatePath(`/hr/payroll/${payrunId}`);
    return { success: "Payrun approved." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to approve payrun." };
  }
}

export async function lockPayrunAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const payrunId = String(formData.get("payrunId") ?? "");
  if (!payrunId) return { error: "Missing payrun." };

  try {
    const session = await guardPayrollLocker();
    await lockPayrun(payrunId, session.user.id);
    revalidatePath("/hr/payroll");
    revalidatePath(`/hr/payroll/${payrunId}`);
    return { success: "Payrun locked." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to lock payrun." };
  }
}

export async function deletePayrunAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const payrunId = String(formData.get("payrunId") ?? "");
  if (!payrunId) return { error: "Missing payrun." };

  try {
    const session = await guardPayroll();
    await deletePayrun(payrunId, session.user.id);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to delete payrun." };
  }

  revalidatePath("/hr/payroll");
  redirect("/hr/payroll");
}

export async function editPayrunLineAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const payrunItemId = String(formData.get("payrunItemId") ?? "");
  const payrunId = String(formData.get("payrunId") ?? "");
  const componentCode = String(formData.get("componentCode") ?? "");
  const amount = Number(formData.get("amount"));

  if (!payrunItemId || !componentCode) return { error: "Missing line details." };

  try {
    await guardPayroll();
    const { editPayrunLine } = await import("@/lib/payroll/edit");
    await editPayrunLine(payrunItemId, componentCode, amount);
    revalidatePath("/hr/payroll");
    if (payrunId) revalidatePath(`/hr/payroll/${payrunId}`);
    return { success: "Pay line updated and statutory amounts recalculated." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to update pay line." };
  }
}

export async function overridePayrunPcbAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const payrunItemId = String(formData.get("payrunItemId") ?? "");
  const payrunId = String(formData.get("payrunId") ?? "");
  const clear =
    String(formData.get("clear") ?? "") === "1" || String(formData.get("pcbMode") ?? "") === "auto";
  const amountRaw = String(formData.get("amount") ?? "");
  const reason = String(formData.get("pcbManualReason") ?? "");
  try {
    const session = await guardPayroll();
    const { overridePayrunPcb } = await import("@/lib/payroll/edit");
    await overridePayrunPcb(
      payrunItemId,
      clear ? null : parsePcbAmount(amountRaw),
      session.user.id,
      reason,
    );
    revalidatePath("/hr/payroll");
    if (payrunId) revalidatePath(`/hr/payroll/${payrunId}`);
    return {
      success: clear
        ? "PCB cleared — using auto calculation."
        : "PCB updated for this and future payruns. Net recalculated.",
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to update PCB." };
  }
}

export async function exportBankAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const payrunId = String(formData.get("payrunId") ?? "");
  const branchId = String(formData.get("branchId") ?? "") || null;
  const format = String(formData.get("format") ?? "bank_csv");
  const { country } = await getOrganizationDisplay();
  const allowed = bankExportOptionsFor(country).map((option) => option.value);
  if (!allowed.includes(format as (typeof allowed)[number])) {
    return { error: "That bank file is not available for this company." };
  }

  try {
    const session = await guardPayroll();
    const { generateBankExport } = await import("@/lib/payroll/exports");
    const result = await generateBankExport(
      payrunId,
      branchId,
      format as "bank_csv" | "bank_maybank" | "bank_cimb",
      session.user.id,
    );
    revalidatePath(`/hr/payroll/${payrunId}`);
    return exportReadyState(result);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to generate bank export." };
  }
}

export async function exportStatutoryAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const payrunId = String(formData.get("payrunId") ?? "");
  const branchId = String(formData.get("branchId") ?? "") || null;
  const statutoryType = String(formData.get("statutoryType") ?? "epf") as
    "epf" | "socso" | "pcb" | "hrdf";

  try {
    const session = await guardPayroll();
    await assertMalaysianOrganization();
    const { generateStatutoryExport } = await import("@/lib/payroll/exports");
    const result = await generateStatutoryExport(
      payrunId,
      branchId,
      statutoryType,
      session.user.id,
    );
    revalidatePath(`/hr/payroll/${payrunId}`);
    return exportReadyState(result);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Failed to generate statutory export.",
    };
  }
}

export async function generateCp8dAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const calendarYear = Number(formData.get("calendarYear"));
  const branchId = String(formData.get("branchId") ?? "") || null;

  try {
    const session = await guardPayroll();
    await assertMalaysianOrganization();
    const { generateCp8dExport } = await import("@/lib/payroll/exports/year-end");
    const result = await generateCp8dExport(calendarYear, session.user.id, branchId);
    return exportReadyState(result);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to generate CP8D export." };
  }
}

export async function generateBorangEAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const calendarYear = Number(formData.get("calendarYear"));
  const branchId = String(formData.get("branchId") ?? "") || null;

  try {
    const session = await guardPayroll();
    await assertMalaysianOrganization();
    const { generateBorangESummary } = await import("@/lib/payroll/exports/year-end");
    const result = await generateBorangESummary(calendarYear, session.user.id, branchId);
    return exportReadyState(result);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to generate Borang E summary." };
  }
}

export async function generatePcb2Action(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const employeeId = String(formData.get("employeeId") ?? "");
  const calendarYear = Number(formData.get("calendarYear"));
  if (!employeeId) return { error: "Missing employee." };
  try {
    const session = await guardPayroll();
    await assertMalaysianOrganization();
    const { generatePcb2Pdf } = await import("@/lib/payroll/exports/year-end");
    const result = await generatePcb2Pdf(employeeId, calendarYear, session.user.id);
    return exportReadyState(result);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to generate PCB II." };
  }
}

export async function generateEaPdfAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const employeeId = String(formData.get("employeeId") ?? "");
  const calendarYear = Number(formData.get("calendarYear"));

  if (!employeeId) return { error: "Missing employee." };

  try {
    const session = await guardPayroll();
    await assertMalaysianOrganization();
    const { generateEaPdfForEmployee } = await import("@/lib/payroll/exports/year-end");
    const result = await generateEaPdfForEmployee(employeeId, calendarYear, session.user.id);
    return exportReadyState(result);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to generate EA PDF." };
  }
}

export async function generateEaPdfBulkAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const calendarYear = Number(formData.get("calendarYear"));
  const branchId = String(formData.get("branchId") ?? "") || null;

  try {
    const session = await guardPayroll();
    await assertMalaysianOrganization();
    const { generateEaPdfBulk } = await import("@/lib/payroll/exports/year-end");
    const result = await generateEaPdfBulk(calendarYear, session.user.id, branchId);
    return exportReadyState(result);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to generate EA PDFs." };
  }
}

export async function createPayGroupAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const parsed = createPayGroupSchema.safeParse({
    name: String(formData.get("name") ?? "").trim(),
    cycle: String(formData.get("cycle") ?? "monthly"),
    cutoffDay: String(formData.get("cutoffDay") ?? "6").trim(),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid pay group details." };
  }

  try {
    await guardPayroll();
    const { createPayGroup } = await import("@/lib/payroll/settings");
    await createPayGroup(parsed.data);
    revalidatePath("/hr/organization/pay-groups");
    return { success: "Pay group created." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to create pay group." };
  }
}

export async function deletePayGroupAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const payGroupId = String(formData.get("payGroupId") ?? "");
  if (!payGroupId) return { error: "Missing pay group." };

  try {
    await guardPayroll();
    const { deletePayGroup } = await import("@/lib/payroll/settings");
    await deletePayGroup(payGroupId);
    revalidatePath("/hr/organization/pay-groups");
    return { success: "Pay group deleted." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to delete pay group." };
  }
}

export async function setEmployeePcbManualAmountAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const employeeId = String(formData.get("employeeId") ?? "");
  const mode = String(formData.get("pcbMode") ?? "auto");
  const raw = String(formData.get("pcbManualAmount") ?? "");
  const reason = String(formData.get("pcbManualReason") ?? "");
  try {
    const session = await guardPayroll();
    const { setEmployeePcbManualAmount } = await import("@/lib/payroll/compensation");
    if (mode === "auto") {
      await setEmployeePcbManualAmount(employeeId, null, session.user.id);
    } else {
      const amount = parsePcbAmount(raw);
      await setEmployeePcbManualAmount(employeeId, amount, session.user.id, reason);
    }
    revalidateEmployee(employeeId);
    return { success: "PCB setting saved." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to save PCB." };
  }
}

export async function saveTerminationSettlementAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const employeeId = String(formData.get("employeeId") ?? "");
  try {
    await guardPayroll();
    const unusedRaw = String(formData.get("unusedLeaveDays") ?? "").trim();
    const { saveTerminationSettlement } = await import("@/lib/payroll/termination-settlement");
    await saveTerminationSettlement({
      employeeId,
      lastWorkingDate: String(formData.get("lastWorkingDate") ?? "").trim() || null,
      terminationKind: String(formData.get("terminationKind") ?? "").trim() || null,
      noticeMode: String(formData.get("noticeMode") ?? "").trim() || null,
      unusedLeaveDays: unusedRaw === "" ? null : Number(unusedRaw),
      includeBenefit: formData.get("includeBenefit") === "on",
    });
    revalidateEmployee(employeeId);
    return {
      success:
        "Termination details saved. The Malaysian payrun covering the last working day will add unused leave, notice pay and any termination benefit.",
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to save termination details." };
  }
}

export async function setPayrollComponentActiveAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  const componentId = String(formData.get("componentId") ?? "");
  const isActive = formData.get("isActive") === "true";

  if (!componentId) return { error: "Missing component." };

  try {
    await guardPayroll();
    const { setPayrollComponentActive } = await import("@/lib/payroll/settings");
    await setPayrollComponentActive(componentId, isActive);
    revalidatePath("/hr/organization/payroll-components");
    return { success: isActive ? "Component activated." : "Component deactivated." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to update component." };
  }
}

export async function uploadAwardPackAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  try {
    await requireModule("payroll");
    await requireRole("hr_administrator");
    const { country } = await getOrganizationDisplay();
    if (country !== "AU") {
      return { error: "Award packs are loaded for Australian companies." };
    }

    const checksum = String(formData.get("checksum") ?? "").trim();
    const uploaded = formData.get("pack");
    let body = "";
    if (uploaded instanceof File && uploaded.size > 0) {
      if (uploaded.size > 1_000_000) return { error: "Award pack file is too large." };
      body = await uploaded.text();
    } else {
      body = String(formData.get("body") ?? "");
    }
    if (!body.trim()) return { error: "Choose the award pack JSON file." };
    if (!checksum) return { error: "Enter the SHA-256 checksum of that file." };

    assertPackChecksum(body, checksum);
    const pack = loadAwardPack(JSON.parse(body));
    const organizationId = await requireOrganizationIdForWrite();
    const supabase = await createClient();
    const { error } = await supabase.from("award_packs").insert({
      organization_id: organizationId,
      name: pack.name,
      source_url: pack.sourceUrl,
      effective_from: pack.effectiveFrom,
      checksum,
      payload: pack,
    });
    if (error) {
      if (error.code === "23505") return { error: "This award pack is already loaded." };
      return { error: error.message };
    }

    revalidatePath("/hr/payroll");
    revalidatePath("/hr/employees", "layout");
    return { success: `${pack.name} loaded.` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not load the award pack." };
  }
}

export async function uploadPaygScheduleAction(
  _prev: HrActionState,
  formData: FormData,
): Promise<HrActionState> {
  try {
    await requireModule("payroll");
    await requireRole("hr_administrator");
    const { country } = await getOrganizationDisplay();
    if (country !== "AU") {
      return { error: "PAYG schedules are loaded for Australian companies." };
    }

    const checksum = String(formData.get("checksum") ?? "").trim();
    const uploaded = formData.get("schedule");
    let body = "";
    if (uploaded instanceof File && uploaded.size > 0) {
      if (uploaded.size > 1_000_000) return { error: "PAYG schedule file is too large." };
      body = await uploaded.text();
    } else {
      body = String(formData.get("body") ?? "");
    }
    if (!body.trim()) return { error: "Choose the PAYG schedule JSON file." };
    if (!checksum) return { error: "Enter the SHA-256 checksum of that file." };

    assertPackChecksum(body, checksum);
    const schedule = loadPaygSchedule(JSON.parse(body));
    const admin = createAdminClient();
    const { data: existing, error: existingError } = await admin
      .from("statutory_rule_versions")
      .select("id")
      .eq("rule_set", "au_payg")
      .eq("checksum", checksum)
      .maybeSingle();
    if (existingError) return { error: existingError.message };
    if (existing) return { error: "This PAYG schedule is already loaded." };

    const { error } = await admin.from("statutory_rule_versions").insert({
      rule_set: "au_payg",
      effective_from: schedule.effectiveFrom,
      effective_to: schedule.effectiveTo,
      source_url: schedule.sourceUrl,
      checksum,
      payload: schedule,
    });
    if (error) return { error: error.message };

    revalidatePath("/hr/payroll");
    return { success: "PAYG schedule loaded. It is used on the next Australian pay run." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not load the PAYG schedule." };
  }
}
