import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { ReportsHub } from "@/components/reports/reports-hub";
import { requireBranchAdminContext } from "@/lib/branch-admin/context";
import { getOrganizationDisplay } from "@/lib/organization-display";

export default async function BranchReportsHubPage() {
  const context = await requireBranchAdminContext();
  const { country } = await getOrganizationDisplay();

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description={`${context.branchName} · operational reports locked to this branch`}
        title="Reports"
      />
      <ReportsHub basePath="/branch-admin/reports" country={country} portal="branch-admin" />
    </div>
  );
}
