import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth/session";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { assertDocumentUpload, uploadOrganizationFile } from "@/lib/files/storage";
import {
  acknowledgementIsComplete,
  employeesMissingAcknowledgement,
} from "@/lib/policies/acknowledgements";
import { assertPolicyKindAllowed, policyKind, type PolicyKind } from "@/lib/policies/kinds";
import { readSignaturePng } from "@/lib/signature/png";
import { createAdminClient } from "@/lib/supabase/admin";

export type { PolicyKind };

export type PolicyListItem = {
  id: string;
  title: string;
  version: number;
  fileId: string | null;
  publishedAt: string;
  acknowledged: boolean;
  missingCount: number;
  requiresSignature: boolean;
  kind: PolicyKind;
};

function duplicateFwis(error: { code?: string; message?: string }, kind: PolicyKind): boolean {
  return kind === "fair_work_information_statement" && (error.code === "23505" || (error.message ?? "").includes("policies_one_fwis_per_org"));
}

async function readPdf(formData: FormData): Promise<{ name: string; type: string; body: Uint8Array }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Attach a PDF.");
  }
  assertDocumentUpload({ name: file.name, type: file.type || "application/pdf", size: file.size });
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Policy files must be PDF.");
  }
  return {
    name: file.name,
    type: file.type || "application/pdf",
    body: new Uint8Array(await file.arrayBuffer()),
  };
}

export async function listPoliciesForEmployee(): Promise<PolicyListItem[]> {
  const { organizationId, employeeId } = await requireEmployeeContext();
  const admin = createAdminClient();
  const { data: policies, error } = await admin
    .from("policies")
    .select("id, title, version, file_id, published_at, requires_signature, kind")
    .eq("organization_id", organizationId)
    .order("title");
  if (error) throw new Error(error.message);

  const ids = (policies ?? []).map((row) => row.id);
  const { data: acks } = ids.length
    ? await admin
        .from("policy_acknowledgements")
        .select("policy_id, version, signature_sha256")
        .eq("organization_id", organizationId)
        .eq("employee_id", employeeId)
        .in("policy_id", ids)
    : { data: [] };

  return (policies ?? []).map((policy) => {
    const latest = (acks ?? [])
      .filter((ack) => ack.policy_id === policy.id)
      .sort((a, b) => Number(b.version) - Number(a.version))[0];
    const requiresSignature = Boolean(policy.requires_signature);
    return {
      id: policy.id,
      title: policy.title,
      version: policy.version,
      fileId: policy.file_id,
      publishedAt: policy.published_at,
      acknowledged: acknowledgementIsComplete({
        requiresSignature,
        acknowledgedVersion: latest ? Number(latest.version) : null,
        policyVersion: Number(policy.version),
        signatureSha256: latest?.signature_sha256 ?? null,
      }),
      missingCount: 0,
      requiresSignature,
      kind: policyKind(policy.kind),
    };
  });
}

export async function listPoliciesForHr(): Promise<Array<PolicyListItem & { missingNames: string[] }>> {
  await requireRole("hr_administrator");
  const organizationId = await requireOrganizationId();
  const admin = createAdminClient();

  const [{ data: policies, error }, { data: employees, error: employeeError }, { data: acks, error: ackError }] =
    await Promise.all([
      admin.from("policies").select("id, title, version, file_id, published_at, requires_signature, kind").eq("organization_id", organizationId).order("title"),
      admin.from("employees").select("id, full_name, status").eq("organization_id", organizationId),
      admin.from("policy_acknowledgements").select("policy_id, employee_id, version, signature_sha256").eq("organization_id", organizationId),
    ]);
  if (error) throw new Error(error.message);
  if (employeeError) throw new Error(employeeError.message);
  if (ackError) throw new Error(ackError.message);

  return (policies ?? []).map((policy) => {
    const requiresSignature = Boolean(policy.requires_signature);
    const missing = employeesMissingAcknowledgement(
      (employees ?? []).map((employee) => ({
        id: employee.id,
        status: employee.status,
        name: employee.full_name,
      })),
      (acks ?? [])
        .filter((ack) => ack.policy_id === policy.id)
        .filter((ack) =>
          acknowledgementIsComplete({
            requiresSignature,
            acknowledgedVersion: Number(ack.version),
            policyVersion: Number(policy.version),
            signatureSha256: ack.signature_sha256,
          }),
        )
        .map((ack) => ({ employeeId: ack.employee_id, version: Number(ack.version) })),
      policy.version,
    );
    return {
      id: policy.id,
      title: policy.title,
      version: policy.version,
      fileId: policy.file_id,
      publishedAt: policy.published_at,
      acknowledged: missing.length === 0,
      missingCount: missing.length,
      missingNames: missing.map((employee) => employee.name),
      requiresSignature,
      kind: policyKind(policy.kind),
    };
  });
}

export async function publishPolicy(formData: FormData): Promise<void> {
  const session = await requireRole("hr_administrator");
  const organizationId = await requireOrganizationId();
  const title = String(formData.get("title") ?? "").trim();
  const policyId = String(formData.get("policyId") ?? "").trim();
  const kind = policyKind(String(formData.get("kind") ?? "policy"));
  const requiresSignature =
    kind === "fair_work_information_statement" ||
    kind === "casual_employment_information_statement" ||
    formData.get("requiresSignature") === "true" ||
    formData.get("requiresSignature") === "on";
  if (!title && !policyId) throw new Error("Enter a policy title.");

  const admin = createAdminClient();
  if (!policyId) {
    const { data: organization, error: organizationError } = await admin
      .from("organizations")
      .select("country")
      .eq("id", organizationId)
      .maybeSingle();
    if (organizationError) throw new Error(organizationError.message);
    assertPolicyKindAllowed(kind, organization?.country === "AU" ? "AU" : "MY");
  }

  const pdf = await readPdf(formData);
  const fileId = await uploadOrganizationFile({
    organizationId,
    category: "policies",
    fileName: pdf.name,
    contentType: pdf.type,
    body: pdf.body,
    uploadedByUserId: session.user.id,
  });

  if (!policyId) {
    const { error } = await admin.from("policies").insert({
      organization_id: organizationId,
      title,
      version: 1,
      file_id: fileId,
      kind,
      requires_signature: requiresSignature,
    });
    if (error) {
      if (duplicateFwis(error, kind)) {
        throw new Error("This organization already has a Fair Work Information Statement.");
      }
      throw new Error(error.message);
    }
  } else {
    const { data: existing, error: existingError } = await admin
      .from("policies")
      .select("id, version, title")
      .eq("id", policyId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (!existing) throw new Error("Policy not found.");

    const { error } = await admin
      .from("policies")
      .update({
        title: title || existing.title,
        version: Number(existing.version) + 1,
        file_id: fileId,
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", policyId)
      .eq("organization_id", organizationId);
    if (error) throw new Error(error.message);
  }

  revalidatePath("/hr/policies");
  revalidatePath("/employee/policies");
}

export async function acknowledgePolicy(formData: FormData): Promise<void> {
  const { organizationId, employeeId, session } = await requireEmployeeContext();
  const policyId = String(formData.get("policyId") ?? "").trim();
  if (!policyId) throw new Error("Policy is required.");

  const admin = createAdminClient();
  const { data: policy, error } = await admin
    .from("policies")
    .select("id, version, requires_signature")
    .eq("id", policyId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!policy) throw new Error("Policy not found.");

  const signatureFields: {
    signature_file_id?: string;
    signature_sha256?: string;
    signer_name?: string;
  } = {};

  if (policy.requires_signature) {
    const drawn = formData.get("signature");
    if (!(drawn instanceof File) || drawn.size === 0) {
      throw new Error("Draw a signature before acknowledging this policy.");
    }
    const { record, file } = await readSignaturePng(drawn, String(formData.get("signerName") ?? ""));
    const fileId = await uploadOrganizationFile({
      organizationId,
      category: "policy_signatures",
      fileName: `policy-signature-${policy.id}-${employeeId}-${Date.now()}.png`,
      contentType: file.type || "image/png",
      body: new Uint8Array(await file.arrayBuffer()),
      uploadedByUserId: session.user.id,
    });
    signatureFields.signature_file_id = fileId;
    signatureFields.signature_sha256 = record.documentSha256;
    signatureFields.signer_name = record.signerName;
  }

  const { error: insertError } = await admin.from("policy_acknowledgements").upsert(
    {
      organization_id: organizationId,
      policy_id: policy.id,
      employee_id: employeeId,
      version: policy.version,
      ...signatureFields,
    },
    {
      onConflict: "policy_id,employee_id,version",
      ignoreDuplicates: !policy.requires_signature,
    },
  );
  if (insertError) throw new Error(insertError.message);

  revalidatePath("/employee/policies");
  revalidatePath("/hr/policies");
}
