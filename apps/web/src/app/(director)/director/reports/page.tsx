import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { ReportsHub } from "@/components/reports/reports-hub";
import { requireRole } from "@/lib/auth/session";
import { getOrganizationDisplay } from "@/lib/organization-display";

export default async function DirectorReportsHubPage() {
  await requireRole("director");
  const { country } = await getOrganizationDisplay();

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Read-only operational reports across the organization."
        title="Reports"
      />
      <ReportsHub basePath="/director/reports" country={country} portal="director" />
    </div>
  );
}
