import type { createAdminClient } from "@/lib/supabase/admin";

type AnnualLeaveBalance = {
  annual_leave_entitlement: number | null;
  annual_leave_carry_forward: number | null;
};

/**
 * Writes an annual leave balance only if it still holds the values the caller read, so
 * overlapping jobs cannot overwrite each other. Returns false when the row has changed.
 */
export async function updateAnnualLeaveIfUnchanged(
  admin: ReturnType<typeof createAdminClient>,
  read: { id: string } & AnnualLeaveBalance,
  patch: Partial<AnnualLeaveBalance>,
): Promise<boolean> {
  let query = admin.from("employees").update(patch).eq("id", read.id);
  for (const column of ["annual_leave_entitlement", "annual_leave_carry_forward"] as const) {
    const value = read[column];
    query = value == null ? query.is(column, null) : query.eq(column, value);
  }

  const { data, error } = await query.select("id");
  if (error) {
    console.error("Failed to update annual leave balance", read.id, error);
    return false;
  }
  return (data ?? []).length > 0;
}

/**
 * Runs a leave job, then once more if some balances changed mid-run. The jobs skip employees
 * they already logged, so the second pass only touches the ones that failed.
 */
export async function runLeaveJobWithRetry<T extends { failedCount: number }>(
  job: () => Promise<T>,
  waitMs = 5_000,
): Promise<T & { firstPass?: T }> {
  const first = await job();
  if (!(first.failedCount > 0)) return first;
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  return { ...(await job()), firstPass: first };
}
