import Link from "next/link";
import { notFound } from "next/navigation";

import { daysToHours } from "@hrms/domain";
import { StatusPill } from "@hrms/ui";

import { ApprovalActions } from "@/components/manager/approval-actions";
import { FormAnswers, formAnswerRows } from "@/components/approvals/form-answers";
import { PortalIcon } from "@/components/portal/portal-icons";
import { PortalSectionCard } from "@/components/portal/portal-section";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { RichText } from "@/components/ui/rich-text";
import { getManagerApprovalDetail } from "@/lib/manager/approvals";
import { requireRole } from "@/lib/auth/session";
import { formatMoney, type DisplayCurrency } from "@/lib/money";

function formatFieldLabel(key: string): string {
  const customLabels: Record<string, string> = {
    isMileage: "Claim Mode",
    distanceKm: "Travel Distance",
    ratePerKm: "Reimbursement Rate",
    claimTypeName: "Claim Category",
    receiptDate: "Receipt / Travel Date",
    leaveTypeName: "Leave Type",
    startDate: "Start Date",
    endDate: "End Date",
    workDate: "Work Date",
    creditDays: "Credit Days",
    halfDay: "Half Day",
  };
  if (customLabels[key]) return customLabels[key];

  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (char) => char.toUpperCase())
    .trim();
}

function formatFieldValue(key: string, value: unknown, currency: DisplayCurrency): string {
  if (value === null || value === undefined || value === "") return "—";
  if (key === "isMileage") {
    return value === true || value === "true" ? "Distance-based Mileage" : "Standard Expense";
  }
  if (key === "distanceKm") {
    return `${value} km`;
  }
  if (key === "ratePerKm") {
    return `${formatMoney(Number(value), currency)} / km`;
  }
  if (key === "amount" && (typeof value === "number" || typeof value === "string")) {
    const num = Number(value);
    if (!Number.isNaN(num)) return formatMoney(num, currency);
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  return String(value);
}

export default async function Page({ params }: { params: Promise<{ stepId: string }> }) {
  await requireRole("manager");
  const { stepId } = await params;
  const detail = await getManagerApprovalDetail(stepId);

  if (!detail) notFound();

  const attachmentFileId = detail.payload.attachmentFileId as string | undefined;
  const attachmentFileName = detail.payload.attachmentFileName as string | undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PortalPageHeader
          description={`${detail.requesterName} · ${detail.requesterEmployeeNumber}`}
          title={`${detail.requestTypeLabel} request`}
        />
        <Link
          className="text-sm font-medium text-[var(--accent-primary)]"
          href="/manager/approvals"
        >
          Back to inbox
        </Link>
      </div>

      <PortalSectionCard
        action={
          <div className="flex items-center gap-2">
            {detail.isEscalated && (
              <StatusPill label="Escalated" tone="warning" />
            )}
            <StatusPill
              label={
                detail.status === "expired"
                  ? "Expired"
                  : detail.status === "cancelled"
                    ? "Cancelled by Employee"
                    : detail.status === "revoked"
                      ? "Revoked by Employee"
                      : detail.status.charAt(0).toUpperCase() + detail.status.slice(1)
              }
              tone={
                detail.status === "pending"
                  ? "warning"
                  : detail.status === "approved"
                    ? "success"
                    : detail.status === "rejected" || detail.status === "revoked"
                      ? "danger"
                      : "neutral"
              }
            />
          </div>
        }
        description={detail.stepLabel ? `${detail.stepLabel} · ${detail.summary}` : detail.summary}
        title="Request summary"
      >
        <dl className="mt-2 grid gap-4 text-sm sm:grid-cols-2">
          {Object.entries(detail.payload)
            .filter(([key]) => !["sourceTable", "sourceId", "attachmentFileId", "attachmentFileName", "answers"].includes(key))
            .map(([key, value]) => {
              const hours =
                key === "days" && detail.standardDayHours !== undefined
                  ? daysToHours(Number(value), detail.standardDayHours)
                  : null;
              return (
                <div className="rounded-[var(--radius-md)] bg-[var(--surface-muted)] px-3 py-2.5" key={key}>
                  <dt className="text-xs text-[var(--foreground-muted)]">
                    {hours === null ? formatFieldLabel(key) : "Hours"}
                  </dt>
                  <dd className="mt-1 font-medium text-[var(--foreground-primary)]">
                    {hours === null
                      ? formatFieldValue(key, value, detail.currency ?? "MYR")
                      : String(hours)}
                  </dd>
                </div>
              );
            })}
          {formAnswerRows(detail.payload) && <FormAnswers rows={formAnswerRows(detail.payload)!} />}
        </dl>

        {attachmentFileId && (
          <div className="mt-4 border-t border-[var(--border-primary)] pt-4">
            <p className="text-xs font-medium text-[var(--foreground-muted)] uppercase tracking-wider">Attachment</p>
            <div className="mt-2">
              <Link
                href={`/api/files/${attachmentFileId}/download`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-medium text-[var(--accent-primary)] hover:underline"
              >
                <PortalIcon name="documents" className="h-4 w-4" />
                <span>{attachmentFileName ?? "Download attachment"}</span>
              </Link>
            </div>
          </div>
        )}
      </PortalSectionCard>

      {/* Resolution Banners vs Decision Form */}
      {detail.canDecide ? (
        <ApprovalActions
          stepId={detail.stepId}
          requesterName={detail.requesterName}
          requestTypeLabel={detail.requestTypeLabel}
        />
      ) : detail.status === "pending" ? (
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-primary)] bg-[var(--surface-muted)] p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-[var(--foreground-primary)]">Awaiting another approver</h3>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            This request is still pending with another approver. You can view it because the requester is on your team.
          </p>
        </div>
      ) : detail.status === "expired" ? (
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-primary)] bg-[var(--surface-muted)] p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-[var(--foreground-primary)]">Request Expired</h3>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            This request expired because the scheduled dates passed without approval.
            Any reserved leave days have been restored to the employee&apos;s balance.
          </p>
        </div>
      ) : detail.status === "approved" ? (
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-primary)] bg-[var(--surface-muted)] p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-[var(--foreground-primary)]">Request Approved</h3>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            This request was approved and processed.
          </p>
          {detail.comment ? (
            <div className="mt-3 rounded-[var(--radius-md)] bg-[var(--surface-card)] px-3 py-2">
              <p className="text-xs font-medium text-[var(--foreground-muted)]">Note</p>
              <RichText className="mt-1" value={detail.comment} />
            </div>
          ) : null}
        </div>
      ) : detail.status === "rejected" ? (
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-primary)] bg-[var(--surface-muted)] p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-[var(--foreground-primary)]">Request Rejected</h3>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            This request was rejected.
          </p>
          {detail.comment ? (
            <div className="mt-3 rounded-[var(--radius-md)] bg-[var(--surface-card)] px-3 py-2">
              <p className="text-xs font-medium text-[var(--foreground-muted)]">Reason</p>
              <RichText className="mt-1" value={detail.comment} />
            </div>
          ) : null}
        </div>
      ) : detail.status === "revoked" ? (
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-primary)] bg-[var(--surface-muted)] p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-[var(--foreground-primary)]">Revoked by Employee</h3>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            This previously approved request was revoked by the employee. Any utilized days or expense reimbursements have been reverted.
          </p>
          {detail.comment ? (
            <div className="mt-3 rounded-[var(--radius-md)] bg-[var(--surface-card)] px-3 py-2">
              <p className="text-xs font-medium text-[var(--foreground-muted)]">Reason</p>
              <RichText className="mt-1" value={detail.comment} />
            </div>
          ) : null}
        </div>
      ) : (
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-primary)] bg-[var(--surface-muted)] p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-[var(--foreground-primary)]">Cancelled by Employee</h3>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            This request was cancelled by the employee. No approval action is required.
          </p>
          {detail.comment ? (
            <div className="mt-3 rounded-[var(--radius-md)] bg-[var(--surface-card)] px-3 py-2">
              <p className="text-xs font-medium text-[var(--foreground-muted)]">Reason</p>
              <RichText className="mt-1" value={detail.comment} />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
