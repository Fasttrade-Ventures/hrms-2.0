import Link from "next/link";

import { SendLetterForm } from "@/components/hr/letters/signatures/send-letter-form";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { PortalSectionCard } from "@/components/portal/portal-section";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { hasModule } from "@/lib/entitlements";
import { listActiveEmployeesForSelect } from "@/lib/employees/queries";
import { listSignableTemplates } from "@/lib/letters/signature-requests";

export default async function Page() {
  await requireRole("hr_administrator", "organization_owner");
  const organizationId = await requireOrganizationId();
  const [templates, employees, canSend] = await Promise.all([
    listSignableTemplates(organizationId),
    listActiveEmployeesForSelect(),
    hasModule("letter_signatures"),
  ]);
  const ready = templates.filter((template) => template.is_active && template.requires_signature);

  return (
    <div className="space-y-8">
      <PortalPageHeader
        actions={
          <Link className="text-sm font-medium text-primary" href="/hr/letters/signatures">
            Back to e-signatures
          </Link>
        }
        description="Choose a letter and an employee. They are emailed a link and can also sign in their portal."
        title="Send letter for signature"
      />
      <PortalSectionCard title="Letter and employee">
        {!canSend ? (
          <p className="mb-4 text-sm text-muted-foreground">
            E-signature for letters is included in the Professional plan.
          </p>
        ) : null}
        {ready.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No general letter has e-signature turned on yet. Turn it on under{" "}
            <Link className="text-primary underline" href="/hr/letters/signatures">
              E-signatures
            </Link>
            .
          </p>
        ) : (
          <SendLetterForm
            disabled={!canSend}
            employees={employees.map((employee) => ({
              id: employee.id,
              full_name: employee.full_name,
              employee_number: employee.employee_number,
            }))}
            templates={ready.map((template) => ({ id: template.id, name: template.name }))}
          />
        )}
      </PortalSectionCard>
    </div>
  );
}
