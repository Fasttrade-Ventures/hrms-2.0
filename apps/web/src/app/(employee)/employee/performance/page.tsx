import { checkInIsDue } from "@hrms/domain";
import { EmployeePerformance } from "@/components/employee/employee-performance";
import { listMyAppraisals } from "@/lib/employee/performance";
import { requireModule } from "@/lib/entitlements";
import {
  CHECK_IN_INTERVAL_DAYS,
  listMyCheckIns,
  utcToday,
  type CheckInNote,
} from "@/lib/performance/check-ins";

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
    <EmployeePerformance
      key={JSON.stringify([notes[0]?.id, checkInError, params.checkInSaved])}
      rows={rows}
      notes={notes}
      interval={CHECK_IN_INTERVAL_DAYS}
      due={due}
      loadError={checkInLoadError}
      saved={!!params.checkInSaved}
      error={checkInError}
    />
  );
}
