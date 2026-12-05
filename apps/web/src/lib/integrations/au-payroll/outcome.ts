export type AccountingPushSyncUpdate = {
  status: "sent" | "failed";
  external_journal_id: string | null;
  last_error: string | null;
  /** A failed push records the error and leaves the pay run locked. */
  leavePayrunLocked: true;
};

/** Sync-row fields for a Xero or MYOB push. Never a pay-run unlock. */
export function accountingPushSyncUpdate(
  input: { ok: true; externalId: string } | { ok: false; responseText: string },
): AccountingPushSyncUpdate {
  if (!input.ok) {
    return {
      status: "failed",
      external_journal_id: null,
      last_error: input.responseText,
      leavePayrunLocked: true,
    };
  }
  return {
    status: "sent",
    external_journal_id: input.externalId,
    last_error: null,
    leavePayrunLocked: true,
  };
}
