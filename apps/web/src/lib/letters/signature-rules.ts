/** Pure rules for HR letter e-signature requests. No I/O. */

export const LETTER_SIGNATURE_TTL_DAYS = 14;
export const LETTER_SIGNATURE_REMINDER_AFTER_DAYS = 3;

export type LetterSignatureStatus = "sent" | "viewed" | "signed" | "withdrawn" | "expired";

export type LetterSignatureRule = {
  status: LetterSignatureStatus;
  expires_at: string;
  sent_at: string;
  reminder_sent_at: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function isOpenStatus(status: LetterSignatureStatus): boolean {
  return status === "sent" || status === "viewed";
}

export function expiryFromSentAt(sentAt: Date): Date {
  return new Date(sentAt.getTime() + LETTER_SIGNATURE_TTL_DAYS * DAY_MS);
}

/** Why a request cannot be signed right now, or `null` when it is open. */
export function closedReason(
  row: LetterSignatureRule,
  now: Date = new Date(),
): "signed" | "withdrawn" | "expired" | null {
  if (row.status === "signed") return "signed";
  if (row.status === "withdrawn") return "withdrawn";
  if (row.status === "expired") return "expired";
  if (new Date(row.expires_at).getTime() <= now.getTime()) return "expired";
  return null;
}

/** Open request, no reminder yet, and at least 3 days since it was sent. */
export function isReminderDue(row: LetterSignatureRule, now: Date = new Date()): boolean {
  if (!isOpenStatus(row.status) || row.reminder_sent_at) return false;
  const dueAt = new Date(row.sent_at).getTime() + LETTER_SIGNATURE_REMINDER_AFTER_DAYS * DAY_MS;
  return now.getTime() >= dueAt;
}

/** Open request whose expiry has passed. */
export function isExpiryDue(row: LetterSignatureRule, now: Date = new Date()): boolean {
  return isOpenStatus(row.status) && new Date(row.expires_at).getTime() <= now.getTime();
}

/** Human date for emails and the portal, in Malaysia time. */
export function formatLetterDate(value: Date | string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kuala_Lumpur",
  }).format(typeof value === "string" ? new Date(value) : value);
}

export const LETTER_STATUS_LABELS: Record<LetterSignatureStatus, string> = {
  sent: "Waiting for signature",
  viewed: "Opened, not signed",
  signed: "Signed",
  withdrawn: "Withdrawn",
  expired: "Expired",
};

/** Badge variant per status, matched to the existing Badge variants. */
export const LETTER_STATUS_VARIANTS: Record<
  LetterSignatureStatus,
  "secondary" | "success" | "outline" | "destructive" | "warning"
> = {
  sent: "secondary",
  viewed: "warning",
  signed: "success",
  withdrawn: "outline",
  expired: "destructive",
};
