import { describe, expect, it } from "vitest";

import {
  closedReason,
  expiryFromSentAt,
  formatLetterDate,
  isExpiryDue,
  isReminderDue,
  LETTER_SIGNATURE_TTL_DAYS,
  LETTER_STATUS_LABELS,
  type LetterSignatureRule,
} from "@/lib/letters/signature-rules";

const DAY = 24 * 60 * 60 * 1000;
const sentAt = new Date("2026-12-20T01:00:00.000Z");

function request(overrides: Partial<LetterSignatureRule> = {}): LetterSignatureRule {
  return {
    status: "sent",
    sent_at: sentAt.toISOString(),
    expires_at: expiryFromSentAt(sentAt).toISOString(),
    reminder_sent_at: null,
    ...overrides,
  };
}

describe("letter signature rules", () => {
  it("expires 14 days after sending", () => {
    expect(LETTER_SIGNATURE_TTL_DAYS).toBe(14);
    expect(expiryFromSentAt(sentAt).getTime() - sentAt.getTime()).toBe(14 * DAY);
  });

  it("keeps sent and viewed requests open until they expire", () => {
    const now = new Date(sentAt.getTime() + 2 * DAY);
    expect(closedReason(request(), now)).toBeNull();
    expect(closedReason(request({ status: "viewed" }), now)).toBeNull();
  });

  it("reports why a request is closed", () => {
    const now = new Date(sentAt.getTime() + DAY);
    expect(closedReason(request({ status: "signed" }), now)).toBe("signed");
    expect(closedReason(request({ status: "withdrawn" }), now)).toBe("withdrawn");
    expect(closedReason(request({ status: "expired" }), now)).toBe("expired");
  });

  it("treats an open request past its expiry as expired", () => {
    const after = new Date(sentAt.getTime() + 15 * DAY);
    expect(closedReason(request(), after)).toBe("expired");
    expect(isExpiryDue(request(), after)).toBe(true);
    expect(isExpiryDue(request(), new Date(sentAt.getTime() + DAY))).toBe(false);
  });

  it("sends one reminder three days after the request was sent", () => {
    expect(isReminderDue(request(), new Date(sentAt.getTime() + 2 * DAY))).toBe(false);
    expect(isReminderDue(request(), new Date(sentAt.getTime() + 3 * DAY))).toBe(true);
    expect(
      isReminderDue(
        request({ reminder_sent_at: new Date(sentAt.getTime() + 3 * DAY).toISOString() }),
        new Date(sentAt.getTime() + 5 * DAY),
      ),
    ).toBe(false);
  });

  it("never sends a reminder for a closed request", () => {
    const now = new Date(sentAt.getTime() + 4 * DAY);
    expect(isReminderDue(request({ status: "signed" }), now)).toBe(false);
    expect(isReminderDue(request({ status: "withdrawn" }), now)).toBe(false);
  });

  it("formats dates in Malaysia time", () => {
    expect(formatLetterDate("2026-12-23T16:30:00.000Z")).toBe("24 Dec 2026");
  });

  it("labels every status", () => {
    expect(Object.keys(LETTER_STATUS_LABELS).sort()).toEqual([
      "expired",
      "sent",
      "signed",
      "viewed",
      "withdrawn",
    ]);
  });
});
