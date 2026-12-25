import { requireRole } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";

import { buildBankCsv, buildCimbFile, buildMaybankFile, mapBankRows } from "./bank";
import { assertMalaysianOrganization } from "./country-guard";
import { resolveBranchEmployerCodes } from "./branch-codes";
import { storePayrollExport } from "./store";
import {
  buildEpfFile,
  buildHrdfFile,
  buildPcbFile,
  buildSocsoFile,
  mapStatutoryRows,
} from "./statutory";
import { loadPayrunBranchItems } from "./store";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import {
  validateEpfExportRows,
  validatePcbExportRows,
  validateSocsoFileContent,
  validateStatutoryExportRows,
} from "./validate";


async function assertExportablePayrun(payrunId: string) {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data } = await supabase
    .from("payroll_payruns")
    .select("status, period_year, period_month")
    .eq("id", payrunId)
    .eq("organization_id", await requireOrganizationId())
    .maybeSingle();

  if (!data) throw new Error("Payrun not found.");
  if (data.status !== "approved" && data.status !== "locked") {
    throw new Error("Exports are available after payrun approval.");
  }
  return data;
}

export async function generateBankExport(
  payrunId: string,
  branchId: string | null,
  format: "bank_csv" | "bank_maybank" | "bank_cimb",
  actorUserId: string,
) {
  await requireModule("payroll");
  await requireRole("hr_administrator");
  const payrun = await assertExportablePayrun(payrunId);
  const items = await loadPayrunBranchItems(payrunId, branchId);
  const periodLabel = `${payrun.period_year}-${String(payrun.period_month).padStart(2, "0")}`;
  const rows = mapBankRows(items, periodLabel);

  const content =
    format === "bank_maybank"
      ? buildMaybankFile(rows)
      : format === "bank_cimb"
        ? buildCimbFile(rows)
        : buildBankCsv(rows);

  return storePayrollExport({
    payrunId,
    branchId,
    exportType: format,
    fileName: `${format}-${periodLabel}-${branchId ?? "org"}.txt`,
    contentType: "text/plain",
    body: new TextEncoder().encode(content),
    generatedBy: actorUserId,
  });
}

export async function generateStatutoryExport(
  payrunId: string,
  branchId: string | null,
  type: "epf" | "socso" | "pcb" | "hrdf",
  actorUserId: string,
  options?: { employerEpfNumber?: string; employerSocsoCode?: string; employerLhdnNumber?: string },
) {
  await requireModule("payroll");
  await requireRole("hr_administrator");
  await assertMalaysianOrganization();
  const payrun = await assertExportablePayrun(payrunId);
  const items = await loadPayrunBranchItems(payrunId, branchId);
  const rows = mapStatutoryRows(items);
  const rowErrors = validateStatutoryExportRows(rows);
  if (rowErrors.length > 0) {
    throw new Error(rowErrors[0]);
  }

  const resolved = await resolveBranchEmployerCodes(branchId);
  const employerCodes = {
    employerEpfNumber: options?.employerEpfNumber ?? resolved.employerEpfNumber,
    employerSocsoCode: options?.employerSocsoCode ?? resolved.employerSocsoCode,
    employerLhdnNumber: options?.employerLhdnNumber ?? resolved.employerLhdnNumber,
  };

  const periodLabel = `${payrun.period_year}-${String(payrun.period_month).padStart(2, "0")}`;
  const branchSuffix = branchId ?? "org";

  let content: string;
  let fileName: string;
  let contentType = "text/plain";
  if (type === "epf") {
    const errors = validateEpfExportRows(rows, employerCodes.employerEpfNumber);
    if (errors.length > 0) throw new Error(errors[0]);
    content = buildEpfFile(rows);
    fileName = `kwsp-form-a-${periodLabel}-${branchSuffix}.csv`;
    contentType = "text/csv";
  } else if (type === "socso") {
    content = buildSocsoFile(rows, employerCodes.employerSocsoCode || "PERKESO", periodLabel);
    const errors = validateSocsoFileContent(content, employerCodes.employerSocsoCode || "PERKESO");
    if (errors.length > 0) throw new Error(errors[0]);
    fileName = `perkeso-${periodLabel}-${branchSuffix}.txt`;
  } else if (type === "pcb") {
    const errors = validatePcbExportRows(rows, employerCodes.employerLhdnNumber);
    if (errors.length > 0) throw new Error(errors[0]);
    const file = buildPcbFile(rows, {
      employerNumber: employerCodes.employerLhdnNumber,
      year: payrun.period_year,
      month: payrun.period_month,
    });
    content = file.content;
    fileName = file.fileName;
  } else {
    content = buildHrdfFile(rows);
    fileName = `hrdf-levy-${periodLabel}-${branchSuffix}.csv`;
    contentType = "text/csv";
  }

  return storePayrollExport({
    payrunId,
    branchId,
    exportType: type,
    fileName,
    contentType,
    body: new TextEncoder().encode(content),
    generatedBy: actorUserId,
  });
}
