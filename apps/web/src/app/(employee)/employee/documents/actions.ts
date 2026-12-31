"use server";

import { revalidatePath } from "next/cache";

import { uploadDocumentSchema } from "@hrms/validation";

import { logDocumentEvent } from "@/lib/audit/log-document-event";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { getMyDocumentComplianceSummary } from "@/lib/employee/documents";
import { workDateLabel } from "@/lib/employee/time-display";
import { requireModule } from "@/lib/entitlements";
import { assertDocumentUpload, uploadOrganizationFile } from "@/lib/files/storage";
import { documentTypesMatch } from "@/lib/hr/document-compliance";
import { queueDocumentComplianceNotifications } from "@/lib/hr/document-notifications";
import { saveEmployeeDocument } from "@/lib/hr/documents";

export type EmployeeDocumentActionState = {
  error?: string;
  success?: string;
};

export async function uploadMyDocumentAction(
  _prev: EmployeeDocumentActionState,
  formData: FormData,
): Promise<EmployeeDocumentActionState> {
  const file = formData.get("file");

  try {
    await requireModule("documents");
    const { employeeId, organizationId, session } = await requireEmployeeContext();

    const folderIdRaw = String(formData.get("folderId") ?? "").trim();
    const parsed = uploadDocumentSchema.safeParse({
      employeeId,
      documentType: formData.get("documentType"),
      folderId: folderIdRaw || null,
      expiresAt: String(formData.get("expiresAt") ?? "").trim() || null,
    });

    if (!parsed.success) return { error: "Invalid document details." };
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };

    const summary = await getMyDocumentComplianceSummary();
    const requiredType = summary.uploadableTypes.find((type) =>
      documentTypesMatch(type.name, parsed.data.documentType),
    );
    if (!requiredType) {
      return { error: "This document is still valid, so it can't be replaced yet." };
    }
    if (requiredType.requiresExpiry && !parsed.data.expiresAt) {
      return { error: "Expiry date is required for this document type." };
    }
    if (
      requiredType.expiresAt &&
      parsed.data.expiresAt &&
      parsed.data.expiresAt <= requiredType.expiresAt
    ) {
      const current = workDateLabel(requiredType.expiresAt, { day: "numeric", month: "short", year: "numeric" });
      return { error: `The new expiry date must be after ${current}.` };
    }

    assertDocumentUpload(file);
    const body = new Uint8Array(await file.arrayBuffer());
    const fileId = await uploadOrganizationFile({
      organizationId,
      category: "employee-documents",
      fileName: file.name,
      contentType: file.type || "application/octet-stream",
      body,
      uploadedByUserId: session.user.id,
    });

    const { id, replaced } = await saveEmployeeDocument({
      organizationId,
      employeeId,
      documentType: parsed.data.documentType,
      fileId,
      folderId: parsed.data.folderId ?? undefined,
      expiresAt: parsed.data.expiresAt,
    });

    await logDocumentEvent({
      organizationId,
      actorUserId: session.user.id,
      action: replaced ? "document.replaced" : "document.uploaded",
      documentId: id,
      metadata: {
        employeeId,
        documentType: parsed.data.documentType,
        fileName: file.name,
        uploadedBy: "employee",
      },
    });

    await queueDocumentComplianceNotifications({
      employeeId,
      documentType: parsed.data.documentType,
    });

    revalidatePath("/employee/documents");
    revalidatePath("/employee/dashboard");
    revalidatePath("/hr/documents/compliance");

    return { success: replaced ? "Document replaced." : "Document uploaded." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to upload document." };
  }
}
