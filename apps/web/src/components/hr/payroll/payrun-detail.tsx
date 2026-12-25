import Link from "next/link";

import { paydaySuperDueDate } from "@hrms/domain";
import { StatusPill } from "@hrms/ui";

import { formatDate, formatDateTime } from "@/components/employee/employee-shared";
import { AuAccountingSyncNote } from "@/components/hr/payroll/au-accounting-sync-note";
import { AuComplianceDownloads } from "@/components/hr/payroll/au-compliance-downloads";
import { PayrunBukucloudPanel } from "@/components/hr/payroll/payrun-bukucloud-panel";
import { PayrunExportPanel } from "@/components/hr/payroll/payrun-export-panel";
import { PayrunPayoutPanel } from "@/components/hr/payroll/payrun-payout-panel";
import { PayrunWorkflowActions } from "@/components/hr/payroll/payrun-workflow-actions";
import { PayrunLinesTable } from "@/components/hr/payroll/payrun-lines-table";
import { PayrunTotalsSummary } from "@/components/hr/payroll/payrun-totals-summary";
import { PayrunCalculatorCompare } from "@/components/hr/payroll/payrun-calculator-compare";
import { DeletePayrunButton } from "@/components/hr/payroll/delete-payrun-button";
import { HrPagination } from "@/components/hr/hr-ui.client";
import type { AuAccountingSyncStatus } from "@/lib/integrations/au-payroll/sync";
import type { BukucloudSyncStatus } from "@/lib/integrations/bukucloud/sync";
import type { PayrunDetail } from "@/lib/payroll/queries";

export function PayrunDetailView({
  payrun,
  branches = [],
  readOnly = false,
  approveOnly = false,
  backHref = "/hr/payroll",
  bukucloudSyncStatus,
  auAccountingSyncs,
  integrationsEnabled = false,
  payoutsEnabled = false,
  payoutBatch = null,
}: {
  payrun: PayrunDetail;
  branches?: Array<{ id: string; name: string }>;
  readOnly?: boolean;
  /** Show approve action only (Director). */
  approveOnly?: boolean;
  backHref?: string;
  bukucloudSyncStatus?: BukucloudSyncStatus;
  auAccountingSyncs?: AuAccountingSyncStatus[];
  integrationsEnabled?: boolean;
  payoutsEnabled?: boolean;
  payoutBatch?: {
    batch: {
      id: string;
      status: string;
      bank_format: string;
      submitted_at: string | null;
      reconciled_at: string | null;
    };
    items: Array<{
      id: string;
      reference: string;
      amount: number;
      status: string;
      failure_reason: string | null;
      paid_at: string | null;
      employees:
        | { full_name: string; employee_number: string }
        | { full_name: string; employee_number: string }[]
        | null;
    }>;
  } | null;
}) {
  const periodLabel = `${payrun.periodYear}-${String(payrun.periodMonth).padStart(2, "0")}`;
  const timeZone = payrun.timeZone;
  const totalPages = Math.max(1, Math.ceil(payrun.itemTotal / payrun.pageSize));
  const pageLinks = Array.from({ length: totalPages }, (_, index) => {
    const pageNumber = index + 1;
    const href = `${backHref}/${payrun.id}?page=${pageNumber}`;
    return { page: pageNumber, href, current: pageNumber === payrun.page };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <StatusPill
          label={payrun.status.replace("_", " ")}
          tone={payrun.status === "locked" ? "success" : "warning"}
        />
        <span className="text-sm text-muted-foreground">
          {payrun.scope === "pay_group" ? payrun.payGroupName ?? "Pay group" : "Organisation-wide"}
          {" · "}
          {payrun.payrunType}
        </span>
        {payrun.payDate ? (
          <span className="text-sm text-muted-foreground">Pay date {payrun.payDate}</span>
        ) : null}
        {payrun.country === "AU" && payrun.payDate ? (
          <span className="text-sm text-muted-foreground">
            Super due {paydaySuperDueDate(payrun.payDate)} (7 business days after payday)
          </span>
        ) : null}
        <Link className="text-sm text-[var(--accent-primary)]" href={backHref}>
          Back to payroll
        </Link>
      </div>

      {payrun.flaggedCount > 0 ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900">
          {payrun.flaggedCount} employee line{payrun.flaggedCount === 1 ? "" : "s"} need resolution before
          approval. The reason is shown under each flagged employee.
        </div>
      ) : null}

      {readOnly && !approveOnly ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <PayrunWorkflowActions
            mode={approveOnly ? "approve-only" : "full"}
            payrunId={payrun.id}
            status={payrun.status}
          />
          {approveOnly ? null : (
            <DeletePayrunButton
              label="Delete payrun"
              payrunId={payrun.id}
              periodLabel={periodLabel}
              status={payrun.status}
            />
          )}
        </div>
      )}

      <PayrunTotalsSummary
        country={payrun.country}
        currency={payrun.currency}
        employeeCount={payrun.itemTotal}
        totals={payrun.totals}
      />

      {readOnly || payrun.itemTotal === 0 ? null : (
        <PayrunCalculatorCompare currency={payrun.currency} payrunId={payrun.id} />
      )}

      <PayrunLinesTable
        country={payrun.country}
        currency={payrun.currency}
        editable={!readOnly && payrun.status === "draft"}
        items={payrun.items}
        payrunId={payrun.id}
        totalsOverride={payrun.totals}
      />

      {payrun.itemTotal > 0 ? (
        <HrPagination
          from={(payrun.page - 1) * payrun.pageSize + 1}
          itemLabel="lines"
          nextHref={
            payrun.page < totalPages
              ? `${backHref}/${payrun.id}?page=${payrun.page + 1}`
              : undefined
          }
          page={payrun.page}
          pageLinks={pageLinks.map(({ page, href }) => ({ page, href }))}
          prevHref={
            payrun.page > 1 ? `${backHref}/${payrun.id}?page=${payrun.page - 1}` : undefined
          }
          to={Math.min(payrun.page * payrun.pageSize, payrun.itemTotal)}
          total={payrun.itemTotal}
        />
      ) : null}

      {readOnly ? null : (
        <PayrunExportPanel
          branches={branches}
          country={payrun.country}
          payrunId={payrun.id}
          status={payrun.status}
        />
      )}

      {readOnly || payrun.country !== "AU" ? null : (
        <AuComplianceDownloads
          payruns={[
            {
              id: payrun.id,
              label: `${payrun.earningPeriodStart} to ${payrun.earningPeriodEnd}`,
              locked: payrun.status === "locked",
            },
          ]}
        />
      )}

      {readOnly || payrun.country !== "AU" ? null : <AuAccountingSyncNote syncs={auAccountingSyncs ?? []} />}

      {readOnly || !bukucloudSyncStatus ? null : (
        <PayrunBukucloudPanel
          integrationsEnabled={integrationsEnabled}
          payrunId={payrun.id}
          status={payrun.status}
          syncStatus={bukucloudSyncStatus}
        />
      )}

      {readOnly || payrun.status !== "locked" ? null : (
        <PayrunPayoutPanel
          batch={payoutBatch?.batch ?? null}
          currency={payrun.currency}
          items={payoutBatch?.items ?? []}
          payoutsEnabled={payoutsEnabled}
          payrunId={payrun.id}
        />
      )}

      <p className="text-xs text-muted-foreground">
        Period {periodLabel} · {formatDate(payrun.earningPeriodStart)} → {formatDate(payrun.earningPeriodEnd)}
        {payrun.lockedAt
          ? ` · Locked ${formatDateTime(payrun.lockedAt, payrun.country, timeZone)}`
          : ""}
      </p>
    </div>
  );
}
