import { notFound } from "next/navigation";

import { formatDate } from "@/components/employee/employee-shared";
import { PayrunDetailView } from "@/components/hr/payroll/payrun-detail";
import { StatutoryPrecheckCard } from "@/components/hr/payroll/statutory-precheck-card";
import { PortalWorkspaceStrip } from "@/components/portal/portal-workspace-strip";
import { requireRole } from "@/lib/auth/session";
import { getEntitlements, requireModule } from "@/lib/entitlements";
import { getAuAccountingSyncStatuses } from "@/lib/integrations/au-payroll/sync";
import { getBukucloudSyncStatus } from "@/lib/integrations/bukucloud/sync";
import { getPayoutBatchForPayrun } from "@/lib/payouts/batches";
import { getPayrunDetail, listPayrunBranches } from "@/lib/payroll/queries";
import { listHrdfIssues, listPublicHolidayIssues, listStatutoryDataGaps } from "@/lib/payroll/statutory-precheck";

export default async function PayrunDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ payrunId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  await requireModule("payroll");
  await requireRole("hr_administrator");
  const { payrunId } = await params;
  const query = await searchParams;
  const page = Number(query.page ?? "1") || 1;
  const [payrun, branches, entitlements, bukucloudSyncStatus, auAccountingSyncs, payoutBatch, statutoryGaps] = await Promise.all([
    getPayrunDetail(payrunId, { page, pageSize: 50 }),
    listPayrunBranches(payrunId).catch(() => []),
    getEntitlements(),
    getBukucloudSyncStatus(payrunId),
    getAuAccountingSyncStatuses(payrunId).catch(() => []),
    getPayoutBatchForPayrun(payrunId).catch(() => null),
    listStatutoryDataGaps().catch(() => []),
  ]);

  if (!payrun) notFound();
  const notices =
    payrun.status === "draft"
      ? (
          await Promise.all([
            listPublicHolidayIssues(payrun.periodYear).catch(() => []),
            listHrdfIssues().catch(() => []),
          ])
        ).flat()
      : [];

  return (
    <div className="space-y-6">
      <PortalWorkspaceStrip
        meta={`${formatDate(payrun.earningPeriodStart)} → ${formatDate(payrun.earningPeriodEnd)}`}
        title={`Payrun ${payrun.periodYear}-${String(payrun.periodMonth).padStart(2, "0")}`}
      />
      {payrun.status === "draft" ? <StatutoryPrecheckCard gaps={statutoryGaps} notices={notices} /> : null}
      <PayrunDetailView
        branches={branches}
        auAccountingSyncs={auAccountingSyncs}
        bukucloudSyncStatus={bukucloudSyncStatus}
        integrationsEnabled={entitlements.hasModule("integrations")}
        payoutBatch={payoutBatch}
        payoutsEnabled={entitlements.hasModule("payouts")}
        payrun={payrun}
      />
    </div>
  );
}
