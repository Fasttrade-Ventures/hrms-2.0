import Link from "next/link";

import { checkInIsDue } from "@hrms/domain";
import { EmptyState, ListCard, StatusPill } from "@hrms/ui";

import { formatDate } from "@/components/employee/employee-shared";
import { PortalIcon } from "@/components/portal/portal-icons";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { PortalPrimaryButton, PortalSectionCard } from "@/components/portal/portal-section";
import { Label } from "@/components/ui/label";
import { listMyAppraisals } from "@/lib/employee/performance";
import { requireModule } from "@/lib/entitlements";
import {
  CHECK_IN_INTERVAL_DAYS,
  listMyCheckIns,
  utcToday,
  type CheckInNote,
} from "@/lib/performance/check-ins";
import { appraisalStatusLabel, appraisalStatusTone } from "@/lib/performance/types";

import { saveMyCheckInAction } from "./actions";

const textareaClass =
  "flex min-h-[88px] w-full rounded-lg border border-input bg-[var(--surface-card)] px-3.5 py-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ checkInSaved?: string; checkInError?: string }>;
}) {
  await requireModule("performance");
  const params = await searchParams;
  const rows = await listMyAppraisals().catch(() => []);

  let notes: CheckInNote[] = [];
  let checkInLoadError: string | null = null;
  try {
    notes = await listMyCheckIns();
  } catch (error) {
    checkInLoadError = error instanceof Error ? error.message : "Could not load check-ins.";
  }

  const lastCheckInOn = notes[0]?.metOn ?? null;
  const due =
    checkInLoadError == null &&
    checkInIsDue({
      lastCheckInOn,
      today: utcToday(),
      intervalDays: CHECK_IN_INTERVAL_DAYS,
    });
  const checkInError = params.checkInError?.slice(0, 300);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Performance reviews, goals, and check-ins between review cycles."
        title="Performance"
      />

      <ListCard
        columns={[
          { key: "cycle", label: "Review cycle" },
          { key: "due", label: "Due", className: "w-32" },
          { key: "ratings", label: "Ratings", className: "w-40" },
          { key: "status", label: "Status", className: "w-36" },
          { key: "action", label: "", className: "w-24" },
        ]}
        empty={
          <EmptyState
            description="Appraisal cycles will appear here when HR publishes a review period."
            icon={<PortalIcon name="performance" className="h-6 w-6" />}
            title="No performance reviews"
          />
        }
        header={<p className="text-sm font-medium">My appraisals ({rows.length})</p>}
        rows={rows.map((row) => ({
          id: row.id,
          cells: {
            cycle: row.cycleName,
            due: formatDate(row.dueDate),
            ratings:
              [
                row.selfRating != null ? `Self ${row.selfRating}/5` : null,
                row.managerRating != null ? `Manager ${row.managerRating}/5` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "—",
            status: (
              <StatusPill
                label={appraisalStatusLabel(row.status)}
                tone={appraisalStatusTone(row.status)}
              />
            ),
            action: (
              <Link
                className="text-sm font-medium text-[var(--accent-primary)]"
                href={`/employee/performance/${row.id}`}
              >
                {row.status === "draft" && !row.cycleClosed ? "Start" : "View"}
              </Link>
            ),
          },
        }))}
      />

      <PortalSectionCard
        description="A note between you and your manager. It is not part of a review cycle or a goal."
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
          {due ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--accent-primary)] bg-[var(--surface-accent-soft)] px-4 py-3 text-sm text-[var(--foreground-primary)]">
              A check-in is due. Add a note for the last two weeks.
              {lastCheckInOn ? ` Last one was ${formatDate(lastCheckInOn)}.` : ""}
            </div>
          ) : lastCheckInOn ? (
            <p className="text-sm text-[var(--foreground-muted)]">
              Last check-in {formatDate(lastCheckInOn)}. The next one is due 14 days after that
              date.
            </p>
          ) : null}

          <form action={saveMyCheckInAction} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="check-in-body">Check-in note</Label>
              <textarea
                className={textareaClass}
                id="check-in-body"
                maxLength={2000}
                name="body"
                placeholder="What moved forward, and what needs attention?"
                required
                rows={4}
              />
            </div>
            <PortalPrimaryButton type="submit">Save check-in</PortalPrimaryButton>
          </form>

          {notes.length ? (
            <ul className="space-y-3 border-t border-[var(--border-primary)] pt-4">
              {notes.map((note) => (
                <li
                  className="rounded-[var(--radius-md)] bg-[var(--surface-muted)] px-3 py-3 sm:px-4"
                  key={note.id}
                >
                  <p className="text-xs text-[var(--foreground-muted)]">
                    {formatDate(note.metOn)} · {note.authorName}
                  </p>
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
