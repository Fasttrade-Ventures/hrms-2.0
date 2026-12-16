import { describe, expect, it } from "vitest";

import { signatureRecord } from "./signature";

describe("signatureRecord", () => {
  it("keeps a named signer and a sha256", () => {
    expect(signatureRecord({
      signerName: "  Ada Wong  ",
      signedAt: "2026-12-04T02:00:00.000Z",
      documentSha256: "a".repeat(64),
    })).toEqual({
      signerName: "Ada Wong",
      signedAt: "2026-12-04T02:00:00.000Z",
      documentSha256: "a".repeat(64),
    });
  });

  it("rejects a blank name and a short hash", () => {
    expect(() => signatureRecord({ signerName: " ", signedAt: "2026-12-04T02:00:00.000Z", documentSha256: "a".repeat(64) })).toThrow(
      "Signer name is required.",
    );
    expect(() => signatureRecord({ signerName: "Ada", signedAt: "2026-12-04T02:00:00.000Z", documentSha256: "abc" })).toThrow(
      "Signature hash must be a sha256 hex string.",
    );
  });

  it("rejects a signedAt that is not an ISO timestamp", () => {
    expect(() => signatureRecord({
      signerName: "Ada",
      signedAt: "4 Dec 2026",
      documentSha256: "a".repeat(64),
    })).toThrow("signedAt must be an ISO timestamp.");
  });
});
