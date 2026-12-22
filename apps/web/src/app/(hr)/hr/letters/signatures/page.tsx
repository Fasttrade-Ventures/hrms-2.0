import Link from "next/link";

import { RequiresSignatureSwitch } from "@/components/hr/letters/signatures/requires-signature-switch";
import { HrLinkButton } from "@/components/hr/hr-ui.client";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { PortalSectionCard } from "@/components/portal/portal-section";
import { Badge } from "@/components/ui/badge";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { hasModule } from "@/lib/entitlements";
import { listLetterRequestsForHr, listSignableTemplates } from "@/lib/letters/signature-requests";
import {
  formatLetterDate,
  LETTER_STATUS_LABELS,
  LETTER_STATUS_VARIANTS,
} from "@/lib/letters/signature-rules";

export default async function Page() {
  await requireRole("hr_administrator", "organization_owner");
  const organizationId = await requireOrganizationId();
  const [requests, templates, canSend] = await Promise.all([
    listLetterRequestsForHr(organizationId),
    listSignableTemplates(organizationId),
    hasModule("letter_signatures"),
  ]);

  return (
    <div className="space-y-8">
      <PortalPageHeader
        actions={
          <>
            <HrLinkButton href="/hr/letters" size="sm" variant="outline">
              Back to letters
            </HrLinkButton>
            {canSend ? (
              <HrLinkButton href="/hr/letters/signatures/new" size="sm">
                Send letter
              </HrLinkButton>
            ) : null}
          </>
        }
        description="Send HR letters for employees to sign in the portal or from an emailed link."
        title="E-signatures"
      />

      {!canSend ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          E-signature for letters is included in the Professional plan. Requests already sent can
          still be signed.
        </p>
      ) : null}

      <PortalSectionCard
        description="Each request is recorded with the time it was sent, viewed, signed or closed."
        title="Sent for signature"
      >
        {requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No letters have been sent for signature yet.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {requests.map((request) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                key={request.id}
              >
                <div className="min-w-0 space-y-1">
                  <Link
                    className="font-medium text-primary"
                    href={`/hr/letters/signatures/${request.id}`}
                  >
                    {request.employee?.full_name ?? "Employee"} · {request.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    Sent {formatLetterDate(request.sent_at)}
                    {request.employee ? ` · ${request.employee.employee_number}` : ""}
                  </p>
                </div>
                <Badge variant={LETTER_STATUS_VARIANTS[request.status]}>
                  {LETTER_STATUS_LABELS[request.status]}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </PortalSectionCard>

      <PortalSectionCard
        description="Turn on e-signature for each general letter that HR sends to employees."
        title="Letters that need e-signature"
      >
        {templates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No general letters yet. Create one under{" "}
            <Link className="text-primary underline" href="/hr/letters?type=general">
              Letters
            </Link>
            , then turn on e-signature here.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {templates.map((template) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                key={template.id}
              >
                <div className="min-w-0 space-y-1">
                  <Link
                    className="font-medium text-primary"
                    href={`/hr/letters/${template.id}/edit`}
                  >
                    {template.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {template.is_active ? "Active" : "Inactive"} · General letter
                  </p>
                </div>
                <RequiresSignatureSwitch
                  checked={template.requires_signature}
                  key={`${template.id}-${template.requires_signature}`}
                  templateId={template.id}
                />
              </li>
            ))}
          </ul>
        )}
      </PortalSectionCard>
    </div>
  );
}
