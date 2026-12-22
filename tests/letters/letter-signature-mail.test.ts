import { describe, expect, it } from "vitest";

import {
  buildLetterSignatureExpiredEmail,
  buildLetterSignatureRequestEmail,
  buildLetterSignatureReminderEmail,
} from "@hrms/platform";

describe("letter signature emails", () => {
  it("includes the one-time sign link when one is available", () => {
    const email = buildLetterSignatureRequestEmail({
      employeeName: "Aisyah Rahman",
      organizationName: "Hirix Sdn Bhd",
      letterTitle: "Final written warning",
      signUrl: "https://app.example/letter/sign/abc123",
      portalUrl: "https://app.example/employee/documents",
      expiresInDays: 14,
    });
    expect(email.subject).toBe("Please sign: Final written warning — Hirix Sdn Bhd");
    expect(email.text).toContain("https://app.example/letter/sign/abc123");
    expect(email.html).toContain('href="https://app.example/letter/sign/abc123"');
    expect(email.text).toContain("expires in 14 days");
  });

  it("falls back to the portal link when no sign link is given", () => {
    const email = buildLetterSignatureRequestEmail({
      employeeName: "Aisyah Rahman",
      organizationName: "Hirix Sdn Bhd",
      letterTitle: "Final written warning",
      portalUrl: "https://app.example/employee/documents",
      expiresInDays: 14,
    });
    expect(email.text).not.toContain("/letter/sign/");
    expect(email.html).toContain("Open my documents");
  });

  it("escapes names and titles in HTML", () => {
    const email = buildLetterSignatureReminderEmail({
      employeeName: "<script>x</script>",
      organizationName: "Hirix",
      letterTitle: "Warning & notice",
      portalUrl: "https://app.example/employee/documents",
      expiresOn: "3 Jan 2027",
    });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("Warning &amp; notice");
  });

  it("tells HR when a request expired without a signature", () => {
    const email = buildLetterSignatureExpiredEmail({
      recipientName: "Siti",
      employeeName: "Aisyah Rahman",
      letterTitle: "Final written warning",
      organizationName: "Hirix Sdn Bhd",
    });
    expect(email.subject).toBe("Signature request expired: Final written warning");
    expect(email.text).toContain("Aisyah Rahman did not sign");
  });
});
