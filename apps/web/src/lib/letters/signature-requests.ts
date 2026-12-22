import { createHash, randomBytes } from "node:crypto";

import {
  sendLetterSignatureExpiredEmail,
  sendLetterSignatureReminderEmail,
  sendLetterSignatureRequestEmail,
  type SendResult,
} from "@hrms/platform";

import { logAuditEvent } from "@/lib/audit/log-event";
import {
  fetchOrganizationFileBytes,
  getSignedDownloadUrl,
  hardDeleteOrganizationFile,
  uploadOrganizationFile,
} from "@/lib/files/storage";
import { readSignaturePng } from "@/lib/signature/png";
import { createAdminClient } from "@/lib/supabase/admin";

import { applyMergeTags, type LetterMergeValues } from "./merge-tags";
import { letterHtmlToText } from "./html-text";
import { getOrganizationLetterContacts } from "./org-contacts";
import { resolveLetterheadBytes } from "./letterhead";
import { renderLetterPdf } from "./render-pdf";
import { appendSignatureCertificate, buildSignatureCertificateLines } from "./signed-letter-pdf";
import {
  expiryFromSentAt,
  formatLetterDate,
  closedReason,
  isExpiryDue,
  isOpenStatus,
  isReminderDue,
  LETTER_SIGNATURE_REMINDER_AFTER_DAYS,
  LETTER_SIGNATURE_TTL_DAYS,
  type LetterSignatureStatus,
} from "./signature-rules";

const DAY_MS = 24 * 60 * 60 * 1000;
const TABLE = "hr_letter_signature_requests";
const PORTAL_DOCUMENTS_PATH = "/employee/documents";

export const LETTER_SIGNATURE_CATEGORY = "hr_letter_signature";
const INK_CATEGORY = "hr_letter_signature_ink";
const SIGNED_CATEGORY = "hr_letter_signed";

const COLUMNS = [
  "id",
  "organization_id",
  "employee_id",
  "template_id",
  "title",
  "content_html",
  "merge_values",
  "details",
  "status",
  "document_file_id",
  "document_sha256",
  "token_hash",
  "requested_by",
  "sent_at",
  "expires_at",
  "viewed_at",
  "reminder_sent_at",
  "signed_at",
  "signer_name",
  "signature_file_id",
  "signature_sha256",
  "signed_document_file_id",
  "signed_document_sha256",
  "employee_document_id",
  "withdrawn_at",
  "expired_at",
  "created_at",
  "updated_at",
].join(", ");

const SELECT_WITH_EMPLOYEE = `${COLUMNS}, employees(full_name, email, employee_number)`;

export type LetterRequestRow = {
  id: string;
  organization_id: string;
  employee_id: string;
  template_id: string | null;
  title: string;
  content_html: string;
  merge_values: LetterMergeValues;
  details: string;
  status: LetterSignatureStatus;
  document_file_id: string | null;
  document_sha256: string;
  token_hash: string | null;
  requested_by: string | null;
  sent_at: string;
  expires_at: string;
  viewed_at: string | null;
  reminder_sent_at: string | null;
  signed_at: string | null;
  signer_name: string | null;
  signature_file_id: string | null;
  signature_sha256: string | null;
  signed_document_file_id: string | null;
  signed_document_sha256: string | null;
  employee_document_id: string | null;
  withdrawn_at: string | null;
  expired_at: string | null;
  created_at: string;
  updated_at: string;
};

type EmployeeRef = { full_name: string; email: string; employee_number: string };

export type LetterRequestWithEmployee = LetterRequestRow & { employee: EmployeeRef | null };

export type LetterTemplateSignatureRow = {
  id: string;
  name: string;
  type: "offer" | "employment_agreement" | "general";
  is_active: boolean;
  requires_signature: boolean;
  updated_at: string;
};

export type SendOutcome = {
  requestId: string;
  emailSent: boolean;
  warning?: string;
  devLink?: string;
};

export type LinkCheck =
  { ok: true; row: LetterRequestWithEmployee } | { ok: false; reason: "invalid" };

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function newToken(): string {
  return randomBytes(32).toString("base64url");
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function describeEmailFailure(result: Extract<SendResult, { sent: false }>): string {
  if (result.reason === "not_configured") {
    return "Email is not configured (set RESEND_API_KEY and MAIL_FROM). The employee can still sign from their portal.";
  }
  return `The email provider rejected the message${result.detail ? `: ${result.detail.slice(0, 200)}` : "."} The employee can still sign from their portal.`;
}

function pickEmployee(value: unknown): EmployeeRef | null {
  if (Array.isArray(value)) return (value[0] as EmployeeRef | undefined) ?? null;
  return (value as EmployeeRef | null) ?? null;
}

function withEmployee(row: Record<string, unknown>): LetterRequestWithEmployee {
  return { ...(row as unknown as LetterRequestRow), employee: pickEmployee(row.employees) };
}

async function orgName(organizationId: string): Promise<string> {
  const { data } = await createAdminClient()
    .from("organizations")
    .select("name")
    .eq("id", organizationId)
    .maybeSingle();
  return (data?.name as string | undefined) ?? "Your employer";
}

async function emailSignRequest(input: {
  to: string;
  employeeName: string;
  organizationName: string;
  letterTitle: string;
  requestId: string;
  token: string;
}): Promise<{ emailSent: boolean; warning?: string; devLink?: string }> {
  const signPath = `/letter/sign/${input.token}`;
  const result = await sendLetterSignatureRequestEmail({
    to: input.to,
    employeeName: input.employeeName,
    organizationName: input.organizationName,
    letterTitle: input.letterTitle,
    signPath,
    portalPath: PORTAL_DOCUMENTS_PATH,
    expiresInDays: LETTER_SIGNATURE_TTL_DAYS,
  });
  if (result.sent) return { emailSent: true };
  return {
    emailSent: false,
    warning: describeEmailFailure(result),
    devLink:
      result.reason === "not_configured" && process.env.NODE_ENV !== "production"
        ? signPath
        : undefined,
  };
}

/* ------------------------------------------------------------------ HR */

export async function listSignableTemplates(
  organizationId: string,
): Promise<LetterTemplateSignatureRow[]> {
  const { data, error } = await createAdminClient()
    .from("hr_letter_templates")
    .select("id, name, type, is_active, requires_signature, updated_at")
    .eq("organization_id", organizationId)
    .eq("type", "general")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as LetterTemplateSignatureRow[];
}

export async function setTemplateRequiresSignature(input: {
  organizationId: string;
  templateId: string;
  requiresSignature: boolean;
}): Promise<void> {
  const { data, error } = await createAdminClient()
    .from("hr_letter_templates")
    .update({ requires_signature: input.requiresSignature, updated_at: new Date().toISOString() })
    .eq("id", input.templateId)
    .eq("organization_id", input.organizationId)
    .eq("type", "general")
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Only general letters can use e-signature.");
}

export async function listLetterRequestsForHr(
  organizationId: string,
): Promise<LetterRequestWithEmployee[]> {
  const { data, error } = await createAdminClient()
    .from(TABLE)
    .select(SELECT_WITH_EMPLOYEE)
    .eq("organization_id", organizationId)
    .order("sent_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => withEmployee(row as unknown as Record<string, unknown>));
}

export async function getLetterRequestForHr(
  organizationId: string,
  requestId: string,
): Promise<LetterRequestWithEmployee | null> {
  const { data, error } = await createAdminClient()
    .from(TABLE)
    .select(SELECT_WITH_EMPLOYEE)
    .eq("id", requestId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? withEmployee(data as unknown as Record<string, unknown>) : null;
}

export async function sendLetterForSignature(input: {
  organizationId: string;
  actorUserId: string;
  templateId: string;
  employeeId: string;
  details: string;
  now?: Date;
}): Promise<SendOutcome> {
  const admin = createAdminClient();
  const now = input.now ?? new Date();

  const { data: template } = await admin
    .from("hr_letter_templates")
    .select("id, name, type, body, letterhead_file_id, is_active, requires_signature")
    .eq("id", input.templateId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();
  if (!template) throw new Error("Letter template not found.");
  if (!template.is_active)
    throw new Error("This template is inactive. Turn it on under Letters first.");
  if (template.type !== "general" || !template.requires_signature) {
    throw new Error("Turn on e-signature for this letter first.");
  }

  const { data: employee } = await admin
    .from("employees")
    .select("id, full_name, email, employee_number, join_date, status, departments(name)")
    .eq("id", input.employeeId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();
  if (!employee) throw new Error("Employee not found.");
  if (employee.status !== "active")
    throw new Error("Only active employees can be sent a letter to sign.");

  const department = Array.isArray(employee.departments)
    ? employee.departments[0]
    : employee.departments;
  const contacts = await getOrganizationLetterContacts(input.organizationId);
  const organizationName = await orgName(input.organizationId);

  const values: LetterMergeValues = {
    employee_name: employee.full_name,
    employee_number: employee.employee_number,
    department: (department as { name?: string } | null)?.name ?? "",
    organization_name: organizationName,
    company_email: contacts.companyEmail,
    company_phone: contacts.companyPhone,
    start_date: formatLetterDate(employee.join_date as string),
    letter_date: formatLetterDate(now),
    details: input.details,
  };

  const letterhead = await resolveLetterheadBytes({
    organizationId: input.organizationId,
    templateLetterheadFileId: template.letterhead_file_id,
  });
  const bytes = await renderLetterPdf(template.body, values, letterhead);
  const documentSha256 = sha256Hex(bytes);
  const documentFileId = await uploadOrganizationFile({
    organizationId: input.organizationId,
    category: LETTER_SIGNATURE_CATEGORY,
    fileName: `${template.name.replace(/[^\w.-]+/g, "-").slice(0, 60) || "letter"}-${Date.now()}.pdf`,
    contentType: "application/pdf",
    body: bytes,
    uploadedByUserId: input.actorUserId,
  });

  const token = newToken();
  const { data: row, error } = await admin
    .from(TABLE)
    .insert({
      organization_id: input.organizationId,
      employee_id: employee.id,
      template_id: template.id,
      title: template.name,
      content_html: template.body,
      merge_values: values,
      details: input.details,
      status: "sent",
      document_file_id: documentFileId,
      document_sha256: documentSha256,
      token_hash: hashToken(token),
      requested_by: input.actorUserId,
      sent_at: now.toISOString(),
      expires_at: expiryFromSentAt(now).toISOString(),
    })
    .select("id")
    .single();
  if (error || !row) {
    await hardDeleteOrganizationFile(documentFileId).catch(() => undefined);
    throw new Error(error?.message ?? "Could not create the signature request.");
  }

  await logAuditEvent({
    organizationId: input.organizationId,
    actorUserId: input.actorUserId,
    action: "letter_signature.sent",
    resourceType: "hr_letter_signature_request",
    resourceId: row.id,
    metadata: { employeeId: employee.id, templateId: template.id, title: template.name },
  });

  const email = await emailSignRequest({
    to: employee.email,
    employeeName: employee.full_name,
    organizationName,
    letterTitle: template.name,
    requestId: row.id,
    token,
  });
  return { requestId: row.id, ...email };
}

export async function resendLetterSignature(input: {
  organizationId: string;
  actorUserId: string;
  requestId: string;
  now?: Date;
}): Promise<SendOutcome> {
  const now = input.now ?? new Date();
  const row = await getLetterRequestForHr(input.organizationId, input.requestId);
  if (!row) throw new Error("Request not found.");
  if (!isOpenStatus(row.status)) throw new Error(`This request is already ${row.status}.`);

  const token = newToken();
  const { data: updated, error } = await createAdminClient()
    .from(TABLE)
    .update({
      token_hash: hashToken(token),
      sent_at: now.toISOString(),
      expires_at: expiryFromSentAt(now).toISOString(),
      reminder_sent_at: null,
      updated_at: now.toISOString(),
    })
    .eq("id", row.id)
    .eq("organization_id", input.organizationId)
    .in("status", ["sent", "viewed"])
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!updated) throw new Error("This request can no longer be sent again.");

  await logAuditEvent({
    organizationId: input.organizationId,
    actorUserId: input.actorUserId,
    action: "letter_signature.resent",
    resourceType: "hr_letter_signature_request",
    resourceId: row.id,
    metadata: { employeeId: row.employee_id },
  });

  const email = await emailSignRequest({
    to: row.employee?.email ?? "",
    employeeName: row.employee?.full_name ?? "Employee",
    organizationName: await orgName(input.organizationId),
    letterTitle: row.title,
    requestId: row.id,
    token,
  });
  return { requestId: row.id, ...email };
}

export async function withdrawLetterSignature(input: {
  organizationId: string;
  actorUserId: string;
  requestId: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const { data, error } = await createAdminClient()
    .from(TABLE)
    .update({ status: "withdrawn", withdrawn_at: now, token_hash: null, updated_at: now })
    .eq("id", input.requestId)
    .eq("organization_id", input.organizationId)
    .in("status", ["sent", "viewed"])
    .select("id, employee_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data)
    throw new Error("Only requests that are still waiting for a signature can be withdrawn.");

  await logAuditEvent({
    organizationId: input.organizationId,
    actorUserId: input.actorUserId,
    action: "letter_signature.withdrawn",
    resourceType: "hr_letter_signature_request",
    resourceId: input.requestId,
    metadata: { employeeId: data.employee_id },
  });
}

export async function getLetterFileUrl(fileId: string | null): Promise<string | null> {
  return fileId ? getSignedDownloadUrl(fileId) : null;
}

/* ------------------------------------------------------------ Employee */

export async function listOpenLetterRequestsForEmployee(
  organizationId: string,
  employeeId: string,
): Promise<LetterRequestRow[]> {
  const { data, error } = await createAdminClient()
    .from(TABLE)
    .select(COLUMNS)
    .eq("organization_id", organizationId)
    .eq("employee_id", employeeId)
    .in("status", ["sent", "viewed"])
    .order("sent_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as LetterRequestRow[];
}

export async function getLetterRequestForEmployee(input: {
  organizationId: string;
  employeeId: string;
  requestId: string;
}): Promise<LetterRequestWithEmployee | null> {
  const { data, error } = await createAdminClient()
    .from(TABLE)
    .select(SELECT_WITH_EMPLOYEE)
    .eq("id", input.requestId)
    .eq("organization_id", input.organizationId)
    .eq("employee_id", input.employeeId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? withEmployee(data as unknown as Record<string, unknown>) : null;
}

/* ---------------------------------------------------------------- Link */

/** Public token check. Only open requests have a token hash, so closed links read as invalid. */
export async function loadLetterRequestByToken(rawToken: string): Promise<LinkCheck> {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 200)
    return { ok: false, reason: "invalid" };
  const { data } = await createAdminClient()
    .from(TABLE)
    .select(SELECT_WITH_EMPLOYEE)
    .eq("token_hash", hashToken(rawToken))
    .maybeSingle();
  if (!data) return { ok: false, reason: "invalid" };
  const row = withEmployee(data as unknown as Record<string, unknown>);
  if (closedReason(row) !== null) return { ok: false, reason: "invalid" };
  return { ok: true, row };
}

/** Record the first time the employee opens the letter. Safe to call more than once. */
export async function markLetterRequestViewed(input: {
  organizationId: string;
  requestId: string;
  employeeId: string;
  now?: Date;
}): Promise<void> {
  const now = (input.now ?? new Date()).toISOString();
  const { data } = await createAdminClient()
    .from(TABLE)
    .update({ status: "viewed", viewed_at: now, updated_at: now })
    .eq("id", input.requestId)
    .eq("organization_id", input.organizationId)
    .eq("employee_id", input.employeeId)
    .eq("status", "sent")
    .is("viewed_at", null)
    .select("id")
    .maybeSingle();
  if (data) {
    await logAuditEvent({
      organizationId: input.organizationId,
      actorUserId: null,
      action: "letter_signature.viewed",
      resourceType: "hr_letter_signature_request",
      resourceId: input.requestId,
      metadata: { employeeId: input.employeeId },
    });
  }
}

/* ---------------------------------------------------------------- Sign */

export type SignLetterInput = {
  row: LetterRequestRow;
  employeeName: string;
  signerName: string;
  signature: File;
  channel: "portal" | "link";
  actorUserId: string | null;
  now?: Date;
};

const CLOSED_MESSAGES: Record<"signed" | "withdrawn" | "expired", string> = {
  signed: "This letter has already been signed.",
  withdrawn: "HR withdrew this request. There is nothing to sign.",
  expired: "This request has expired. Ask HR to send it again.",
};

/**
 * Store the drawn signature, add a signature page to the letter, file the signed PDF in
 * the employee's documents and mark the request signed. Every write is re-checked so two
 * submissions cannot both succeed.
 */
export async function signLetterRequest(input: SignLetterInput): Promise<{ signedAt: string }> {
  const now = input.now ?? new Date();
  const closed = closedReason(input.row, now);
  if (closed) throw new Error(CLOSED_MESSAGES[closed]);
  if (!input.row.document_file_id)
    throw new Error("The letter file is missing. Ask HR to send it again.");

  if (input.signature.type !== "image/png") throw new Error("Draw your signature to sign.");
  const { record, file } = await readSignaturePng(input.signature, input.signerName);
  const signaturePng = new Uint8Array(await file.arrayBuffer());
  const unsignedPdf = await fetchOrganizationFileBytes(input.row.document_file_id);
  if (!unsignedPdf) throw new Error("The letter file is missing. Ask HR to send it again.");

  const organizationId = input.row.organization_id;
  const organizationName = await orgName(organizationId);
  const lines = buildSignatureCertificateLines({
    title: input.row.title,
    employeeName: input.employeeName,
    signerName: record.signerName,
    signedAt: formatSignedAt(record.signedAt),
    documentSha256: input.row.document_sha256,
    signatureSha256: record.documentSha256,
    requestId: input.row.id,
    organizationName,
  });
  const signedPdf = await appendSignatureCertificate({ unsignedPdf, signaturePng, lines });
  const signedSha256 = sha256Hex(signedPdf);

  const admin = createAdminClient();
  const signatureFileId = await uploadOrganizationFile({
    organizationId,
    category: INK_CATEGORY,
    fileName: `signature-${input.row.id}.png`,
    contentType: "image/png",
    body: signaturePng,
    uploadedByUserId: input.actorUserId,
  });
  const signedFileId = await uploadOrganizationFile({
    organizationId,
    category: SIGNED_CATEGORY,
    fileName: `signed-letter-${input.row.id}.pdf`,
    contentType: "application/pdf",
    body: signedPdf,
    uploadedByUserId: input.actorUserId,
  });

  const { data: document, error: documentError } = await admin
    .from("employee_documents")
    .insert({
      organization_id: organizationId,
      employee_id: input.row.employee_id,
      document_type: `Signed letter: ${input.row.title} (${input.row.id.slice(0, 8)})`,
      file_id: signedFileId,
    })
    .select("id")
    .single();
  if (documentError || !document) {
    await cleanupSigningFiles([signatureFileId, signedFileId]);
    throw new Error(documentError?.message ?? "Could not file the signed letter.");
  }

  const signedAt = record.signedAt;
  const { data: updated, error } = await admin
    .from(TABLE)
    .update({
      status: "signed",
      signed_at: signedAt,
      signer_name: record.signerName,
      signature_file_id: signatureFileId,
      signature_sha256: record.documentSha256,
      signed_document_file_id: signedFileId,
      signed_document_sha256: signedSha256,
      employee_document_id: document.id,
      token_hash: null,
      updated_at: signedAt,
    })
    .eq("id", input.row.id)
    .eq("organization_id", organizationId)
    .in("status", ["sent", "viewed"])
    .select("id")
    .maybeSingle();
  if (error || !updated) {
    await admin.from("employee_documents").delete().eq("id", document.id);
    await cleanupSigningFiles([signatureFileId, signedFileId]);
    throw new Error(error?.message ?? "This request is no longer open for signing.");
  }

  await logAuditEvent({
    organizationId,
    actorUserId: input.actorUserId,
    action: "letter_signature.signed",
    resourceType: "hr_letter_signature_request",
    resourceId: input.row.id,
    metadata: {
      employeeId: input.row.employee_id,
      channel: input.channel,
      signedDocumentSha256: signedSha256,
      signatureSha256: record.documentSha256,
    },
  });

  return { signedAt };
}

async function cleanupSigningFiles(fileIds: string[]): Promise<void> {
  for (const fileId of fileIds) {
    await hardDeleteOrganizationFile(fileId).catch(() => undefined);
  }
}

function formatSignedAt(iso: string): string {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kuala_Lumpur",
  }).format(new Date(iso));
  return `${formatted} (Malaysia time)`;
}

/* ----------------------------------------------------------- Read text */

/** The letter text the employee reads, built with the same rules as the PDF. */
export function letterParagraphs(
  row: Pick<LetterRequestRow, "content_html" | "merge_values">,
): string[] {
  return applyMergeTags(letterHtmlToText(row.content_html), row.merge_values)
    .split("\n")
    .map((line) => line.trimEnd());
}

/* ------------------------------------------------------ Cron: reminders */

/**
 * Daily job across all organisations: send one reminder three days after an unsigned
 * request was sent, and expire requests whose window has passed (telling the HR sender).
 */
export async function runLetterSignatureMaintenance(
  now: Date = new Date(),
): Promise<{ reminded: number; expired: number }> {
  const admin = createAdminClient();
  const reminderCutoff = new Date(now.getTime() - LETTER_SIGNATURE_REMINDER_AFTER_DAYS * DAY_MS);

  const { data: reminderRows, error: reminderError } = await admin
    .from(TABLE)
    .select(SELECT_WITH_EMPLOYEE)
    .in("status", ["sent", "viewed"])
    .is("reminder_sent_at", null)
    .gt("expires_at", now.toISOString())
    .lte("sent_at", reminderCutoff.toISOString())
    .limit(200);
  if (reminderError) throw new Error(reminderError.message);

  let reminded = 0;
  for (const raw of reminderRows ?? []) {
    const row = withEmployee(raw as unknown as Record<string, unknown>);
    if (!isReminderDue(row, now) || !row.employee?.email) continue;
    const result = await sendLetterSignatureReminderEmail({
      to: row.employee.email,
      employeeName: row.employee.full_name,
      organizationName: await orgName(row.organization_id),
      letterTitle: row.title,
      portalPath: PORTAL_DOCUMENTS_PATH,
      expiresOn: formatLetterDate(row.expires_at),
    });
    if (!result.sent) continue;
    await admin
      .from(TABLE)
      .update({ reminder_sent_at: now.toISOString() })
      .eq("id", row.id)
      .is("reminder_sent_at", null);
    reminded += 1;
  }

  const { data: expiringRows, error: expiringError } = await admin
    .from(TABLE)
    .select(SELECT_WITH_EMPLOYEE)
    .in("status", ["sent", "viewed"])
    .lte("expires_at", now.toISOString())
    .limit(200);
  if (expiringError) throw new Error(expiringError.message);

  let expired = 0;
  for (const raw of expiringRows ?? []) {
    const row = withEmployee(raw as unknown as Record<string, unknown>);
    if (!isExpiryDue(row, now)) continue;
    const { data: closed } = await admin
      .from(TABLE)
      .update({
        status: "expired",
        expired_at: now.toISOString(),
        token_hash: null,
        updated_at: now.toISOString(),
      })
      .eq("id", row.id)
      .in("status", ["sent", "viewed"])
      .select("id")
      .maybeSingle();
    if (!closed) continue;
    expired += 1;

    await logAuditEvent({
      organizationId: row.organization_id,
      actorUserId: null,
      action: "letter_signature.expired",
      resourceType: "hr_letter_signature_request",
      resourceId: row.id,
      metadata: { employeeId: row.employee_id },
    });

    if (row.requested_by) {
      const { data: sender } = await admin.auth.admin.getUserById(row.requested_by);
      const senderEmail = sender.user?.email;
      if (senderEmail) {
        await sendLetterSignatureExpiredEmail({
          to: senderEmail,
          recipientName: sender.user?.user_metadata?.full_name ?? "there",
          employeeName: row.employee?.full_name ?? "The employee",
          letterTitle: row.title,
          organizationName: await orgName(row.organization_id),
        });
      }
    }
  }

  return { reminded, expired };
}
