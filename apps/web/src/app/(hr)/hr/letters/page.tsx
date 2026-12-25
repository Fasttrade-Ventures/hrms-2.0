import { HrLinkButton } from "@/components/hr/hr-ui.client";
import { OrganizationLetterContactsSection } from "@/components/hr/letters/organization-letter-contacts-section";
import { OrganizationLetterheadSection } from "@/components/hr/letters/organization-letterhead-section";
import { LetterTemplateList } from "@/components/hr/letters/letter-template-list";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { getOrganizationLetterheadFileId } from "@/lib/letters/letterhead";
import { getOrganizationLetterContacts } from "@/lib/letters/org-contacts";
import { listLetterTemplates } from "@/lib/letters/templates";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  await requireRole("hr_administrator", "organization_owner");
  const { type } = await searchParams;
  const typeFilter =
    type === "offer" || type === "employment_agreement" || type === "general" ? type : undefined;
  const organizationId = await requireOrganizationId();
  const [templates, letterheadFileId, contacts] = await Promise.all([
    listLetterTemplates({ type: typeFilter }),
    getOrganizationLetterheadFileId(organizationId),
    getOrganizationLetterContacts(organizationId),
  ]);

  return (
    <div className="space-y-8">
      <PortalPageHeader
        actions={
          <HrLinkButton href="/hr/letters/signatures" size="sm" variant="outline">
            E-signatures
          </HrLinkButton>
        }
        description="Offer, employment agreement and general letter templates. General letters can be sent for e-signature."
        title="Letters"
      />
      <OrganizationLetterheadSection letterheadFileId={letterheadFileId} />
      <OrganizationLetterContactsSection
        companyAddress={contacts.companyAddress}
        companyEmail={contacts.companyEmail}
        companyPhone={contacts.companyPhone}
      />
      <LetterTemplateList templates={templates} typeFilter={typeFilter} />
    </div>
  );
}
