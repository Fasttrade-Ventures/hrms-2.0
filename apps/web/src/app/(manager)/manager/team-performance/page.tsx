import Link from "next/link";

import { EmptyState, ListCard, StatusPill } from "@hrms/ui";

import { formatDate } from "@/components/employee/employee-shared";
import { PortalIcon } from "@/components/portal/portal-icons";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { PortalPrimaryButton, PortalSectionCard } from "@/components/portal/portal-section";
import { Label } from "@/components/ui/label";
import { requireRole } from "@/lib/auth/session";
import { requireModule } from "@/lib/entitlements";
import { listTeamPerformance } from "@/lib/manager/performance";
import {
  listDirectReportCheckIns,
  type CheckInNote,
  type DirectReportCheckIn,
} from "@/lib/performance/check-ins";
import { appraisalStatusLabel, appraisalStatusTone } from "@/lib/performance/types";

import { saveDirectReportCheckInAction } from "./actions";

const fieldClass =
  "flex h-10 w-full rounded-lg border border-input bg-[var(--surface-card)] px-3.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const textareaClass =
  "flex min-h-[88px] w-full rounded-lg border border-input bg-[var(--surface-card)] px-3.5 py-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ checkInSaved?: string; checkInError?: string }>;
}) {
  await requireRole("manager");
  await requireModule("performance");
  const params = await searchParams;
  const rows = await listTeamPerformance().catch(() => []);

  let reports: DirectReportCheckIn[] = [];
  let notes: CheckInNote[] = [];
  let checkInLoadError: string | null = null;
  try {
    const loaded = await listDirectReportCheckIns();
    reports = loaded.reports;
    notes = loaded.notes;
  } catch (error) {
    checkInLoadError = error instanceof Error ? error.message : "Could not load check-ins.";
  }

  const dueCount = reports.filter((report) => report.due).length;
  const checkInError = params.checkInError?.slice(0, 300);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Performance appraisals and check-ins for your direct reports."
        title="Team Performance"
      />

      <ListCard
        columns={[
          { key: "employee", label: "Employee", className: "min-w-0 flex-1" },
          { key: "cycle", label: "Cycle", className: "hidden sm:block min-w-0 flex-1" },
          { key: "status", label: "Status", className: "w-32 sm:w-36 text-right sm:text-left" },
          { key: "action", label: "", className: "w-20 text-right" },
        ]}
        empty={
          <EmptyState
            description="Appraisal cycles will appear here when HR creates review cycles."
            icon={<PortalIcon name="team-performance" className="h-6 w-6" />}
            title="No appraisals"
          />
        }
        header={<p className="text-sm font-medium">Appraisals ({rows.length})</p>}
        rows={rows.map((row) => ({
          id: row.id,
          cells: {
            employee: (
              <div className="space-y-1">
                <div className="font-semibold text-[var(--foreground-primary)]">
                  {row.employeeName}
                </div>
                <div className="block sm:hidden text-xs text-[var(--foreground-muted)] leading-normal">
                  {[
                    row.cycleName,
                    row.selfRating != null ? `Self ${row.selfRating}/5` : null,
                    row.managerRating != null ? `Manager ${row.managerRating}/5` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
            ),
            cycle: [
              row.cycleName,
              row.selfRating != null ? `Self ${row.selfRating}/5` : null,
              row.managerRating != null ? `Manager ${row.managerRating}/5` : null,
            ]
              .filter(Boolean)
              .join(" · "),
            status: (
              <StatusPill
                label={appraisalStatusLabel(row.status)}
                tone={appraisalStatusTone(row.status)}
              />
            ),
            action: (
              <Link
                className="text-sm font-medium text-[var(--accent-primary)] hover:underline"
                href={`/manager/team-performance/${row.id}`}
              >
                {row.canReview ? "Review" : "View"}
              </Link>
            ),
          },
        }))}
      />

      <PortalSectionCard
        description={
          reports.length === 0
            ? "A note for a direct report. It is not part of a review cycle or a goal."
            : dueCount > 0
              ? `${dueCount} direct ${dueCount === 1 ? "report is" : "reports are"} due for a check-in.`
              : "No one is due. A check-in is due 14 days after the last note."
        }
        title="Check-ins"
      >
        <div className="space-y-4">
          {params.checkInSaved ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--accent-primary)] bg-[var(--surface-accent-soft)] px-4 py-3 text-sm text-[var(--foreground-primary)]">
              Check-in saved.
            </div>
          ) : null}
          {checkInError ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--foreground-primary)]">
              {checkInError}
            </div>
          ) : null}
          {checkInLoadError ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--foreground-primary)]">
              {checkInLoadError}
            </div>
          ) : null}

          {reports.length ? (
            <form action={saveDirectReportCheckInAction} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="check-in-employee">Direct report</Label>
                <select
                  className={fieldClass}
                  defaultValue=""
                  id="check-in-employee"
                  name="employeeId"
                  required
                >
                  <option disabled value="">
                    Select a direct report
                  </option>
                  {reports.map((report) => (
                    <option key={report.id} value={report.id}>
                      {report.name}
                      {report.due ? " · Due" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="check-in-body">Check-in note</Label>
                <textarea
                  className={textareaClass}
                  id="check-in-body"
                  maxLength={2000}
                  name="body"
                  placeholder="What did you cover with this person?"
                  required
                  rows={4}
                />
              </div>
              <PortalPrimaryButton type="submit">Save check-in</PortalPrimaryButton>
            </form>
          ) : checkInLoadError ? null : (
            <p className="text-sm text-[var(--foreground-muted)]">
              Assign direct reports in HR before recording a check-in.
            </p>
          )}

          {notes.length ? (
            <ul className="space-y-3 border-t border-[var(--border-primary)] pt-4">
              {notes.map((note) => (
                <li
                  className="rounded-[var(--radius-md)] bg-[var(--surface-muted)] px-3 py-3 sm:px-4"
                  key={note.id}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-[var(--foreground-primary)]">
                      {note.employeeName}
                    </p>
                    <p className="text-xs text-[var(--foreground-muted)]">
                      {formatDate(note.metOn)} · {note.authorName}
                    </p>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--foreground-secondary)]">
                    {note.body}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </PortalSectionCard>
    </div>
  );
}
