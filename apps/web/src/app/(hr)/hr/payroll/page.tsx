import { EmptyState } from "@hrms/ui";

import { AuComplianceDownloads } from "@/components/hr/payroll/au-compliance-downloads";
import { AuPayFileForm } from "@/components/hr/payroll/au-pay-file-form";
import { AwardPackUploadForm } from "@/components/hr/payroll/award-pack-upload-form";
import { PaygScheduleUploadForm } from "@/components/hr/payroll/payg-schedule-upload-form";
import { PayrollHubTabs } from "@/components/hr/payroll/payroll-hub-tabs";
import { PayrunListTable } from "@/components/hr/payroll/payrun-list-table";
import { HrLinkButton } from "@/components/hr/hr-ui.client";
import { PortalIcon } from "@/components/portal/portal-icons";
import { PortalListPage } from "@/components/portal/portal-list-page";
import { requireRole } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import { getOrganizationDisplay } from "@/lib/organization-display";
import {
  payrollEmptyDescription,
  payrollHubDescription,
  showAuPayFile,
} from "@/lib/payroll/export-options";
import { listPayruns } from "@/lib/payroll/queries";

export default async function Page() {
  const [, , payruns, { country }] = await Promise.all([
    requireModule("payroll"),
    requireRole("hr_administrator"),
    listPayruns().catch(() => []),
    getOrganizationDisplay(),
  ]);

  const auComplianceSlot = showAuPayFile(country) ? (
    <>
      <AuPayFileForm />
      <AuComplianceDownloads
        payruns={payruns
          .filter((payrun) => payrun.status === "locked")
          .map((payrun) => ({
            id: payrun.id,
            label: `${payrun.earningPeriodStart} to ${payrun.earningPeriodEnd}${
              payrun.payrunType === "adjustment" ? " (adjustment)" : ""
            }`,
            href: `/hr/payroll/${payrun.id}`,
            locked: true,
          }))}
      />
      <AwardPackUploadForm />
      <PaygScheduleUploadForm />
    </>
  ) : undefined;

  const payrunsSlot =
    payruns.length === 0 ? (
      <EmptyState
        action={<HrLinkButton href="/hr/payroll/new">Create payrun</HrLinkButton>}
        description={payrollEmptyDescription(country)}
        icon={<PortalIcon name="payroll" />}
        title="No payruns yet"
      />
    ) : (
      <PayrunListTable payruns={payruns} />
    );

  return (
    <PortalListPage
      actions={<HrLinkButton href="/hr/payroll/new">+ New pay run</HrLinkButton>}
      description={payrollHubDescription(country)}
      title="Payroll"
    >
      <PayrollHubTabs
        auComplianceSlot={auComplianceSlot}
        country={country === "AU" ? "AU" : "MY"}
        payrunsSlot={payrunsSlot}
      />
    </PortalListPage>
  );
}
