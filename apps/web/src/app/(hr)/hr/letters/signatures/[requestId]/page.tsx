import Link from "next/link";
import { notFound } from "next/navigation";

import { RequestActions } from "@/components/hr/letters/signatures/request-actions";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { PortalSectionCard } from "@/components/portal/portal-section";
import { Badge } from "@/components/ui/badge";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { getLetterFileUrl, getLetterRequestForHr } from "@/lib/letters/signature-requests";
import {
  formatLetterDate,
  isOpenStatus,
  LETTER_STATUS_LABELS,
  LETTER_STATUS_VARIANTS,
} from "@/lib/letters/signature-rules";

export const dynamic = "force-dynamic";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ requestId: string }>;
  searchParams: Promise<{ email?: string }>;
}) {
  await requireRole("hr_administrator", "organization_owner");
  const { requestId } = await params;
  const { email } = await searchParams;
  const organizationId = await requireOrganizationId();
  const row = await getLetterRequestForHr(organizationId, requestId);
  if (!row) notFound();

  const open = isOpenStatus(row.status);
  const [letterUrl, signedUrl] = await Promise.all([
    getLetterFileUrl(row.document_file_id),
    getLetterFileUrl(row.signed_document_file_id),
  ]);

  const steps = [
    { label: "Sent", at: row.sent_at, done: true },
    { label: "Opened by employee", at: row.viewed_at, done: Boolean(row.viewed_at) },
    { label: "Signed", at: row.signed_at, done: Boolean(row.signed_at) },
    { label: "Withdrawn", at: row.withdrawn_at, done: Boolean(row.withdrawn_at) },
    { label: "Expired", at: row.expired_at, done: Boolean(row.expired_at) },
  ].filter((step) => step.done || step.label === "Signed" || step.label === "Opened by employee");

  return (
    <div className="space-y-8">
      <PortalPageHeader
        actions={
          <Link className="text-sm font-medium text-primary" href="/hr/letters/signatures">
            Back to e-signatures
          </Link>
        }
        description={`${row.employee?.full_name ?? "Employee"} · ${row.employee?.employee_number ?? ""}`}
        title={row.title}
      />

      {email ? (
        <p
          className="rounded-lg border border-amber-500/30 bg-amber-50 p-4 text-sm text-amber-800"
          role="status"
        >
          <strong>Request saved, email not sent.</strong> {email}
        </p>
      ) : null}

      <PortalSectionCard title="Status">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={LETTER_STATUS_VARIANTS[row.status]}>
            {LETTER_STATUS_LABELS[row.status]}
          </Badge>
          {open ? (
            <span className="text-sm text-muted-foreground">
              Expires {formatLetterDate(row.expires_at)}
            </span>
          ) : null}
          {row.reminder_sent_at ? (
            <span className="text-sm text-muted-foreground">
              Reminder sent {formatLetterDate(row.reminder_sent_at)}
            </span>
          ) : null}
        </div>
        <ol className="mt-4 grid gap-2 text-sm">
          {steps.map((step) => (
            <li key={step.label}>
              <strong>{step.label}</strong>
              {step.at ? ` · ${formatLetterDate(step.at)}` : " · Not yet"}
            </li>
          ))}
        </ol>
        {row.signed_at ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Signed by {row.signer_name} on {formatLetterDate(row.signed_at)}. The signed copy is
            filed in the employee&apos;s documents.
          </p>
        ) : null}
      </PortalSectionCard>

      <PortalSectionCard title="Files">
        <div className="flex flex-wrap gap-4 text-sm">
          {letterUrl ? (
            <a className="font-medium text-primary underline" href={letterUrl}>
              Letter as sent (PDF)
            </a>
          ) : null}
          {signedUrl ? (
            <a className="font-medium text-primary underline" href={signedUrl}>
              Signed copy (PDF)
            </a>
          ) : null}
        </div>
        {row.details ? (
          <p className="mt-4 text-sm">
            <span className="text-muted-foreground">Details:</span> {row.details}
          </p>
        ) : null}
      </PortalSectionCard>

      {open ? (
        <PortalSectionCard
          description="Sending again creates a new link. The old link stops working."
          title="Actions"
        >
          <RequestActions requestId={row.id} />
        </PortalSectionCard>
      ) : null}
    </div>
  );
}
