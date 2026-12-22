import { describe, expect, it } from "vitest";

import { renderLetterPdf } from "@/lib/letters/render-pdf";
import {
  appendSignatureCertificate,
  buildSignatureCertificateLines,
  pdfPageCount,
} from "@/lib/letters/signed-letter-pdf";

// A valid 1x1 PNG, enough to embed as a signature image in the test.
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);

describe("signed letter PDF", () => {
  it("adds one signature page and keeps every letter page", async () => {
    const unsigned = await renderLetterPdf("Dear {{employee_name}},\n\nThis is a warning letter.", {
      employee_name: "Aisyah Rahman",
    });
    const lines = buildSignatureCertificateLines({
      title: "Final written warning",
      employeeName: "Aisyah Rahman",
      signerName: "Aisyah Rahman",
      signedAt: "24 Dec 2026, 10:03 (Malaysia time)",
      documentSha256: SHA_A,
      signatureSha256: SHA_B,
      requestId: "7c1e0000-0000-4000-8000-000000000000",
      organizationName: "Hirix Sdn Bhd",
    });

    const signed = await appendSignatureCertificate({
      unsignedPdf: unsigned,
      signaturePng: new Uint8Array(PNG_1X1),
      lines,
    });

    expect(await pdfPageCount(signed)).toBe((await pdfPageCount(unsigned)) + 1);
    expect(signed.byteLength).toBeGreaterThan(unsigned.byteLength);
  });

  it("prints the hashes and who signed on the signature page", () => {
    const lines = buildSignatureCertificateLines({
      title: "Final written warning",
      employeeName: "Aisyah Rahman",
      signerName: "Aisyah Rahman",
      signedAt: "24 Dec 2026, 10:03 (Malaysia time)",
      documentSha256: SHA_A,
      signatureSha256: SHA_B,
      requestId: "req-1",
      organizationName: "Hirix Sdn Bhd",
    });
    const text = lines.join("\n");
    expect(text).toContain(`Letter content SHA-256 (before signing):\n${SHA_A}`);
    expect(text).toContain(`Signature image SHA-256:\n${SHA_B}`);
    expect(text).toContain("Signed by (typed name): Aisyah Rahman");
    expect(text).toContain("Request ID: req-1");
  });
});
