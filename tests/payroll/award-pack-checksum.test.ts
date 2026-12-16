import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { assertPackChecksum } from "@/lib/payroll/au/pack-checksum";

describe("assertPackChecksum", () => {
  it("accepts the sha256 of the raw body", () => {
    const body = '{"id":"fixture-award"}';
    const checksum = createHash("sha256").update(body).digest("hex");
    expect(() => assertPackChecksum(body, checksum)).not.toThrow();
  });

  it("rejects a tampered body", () => {
    expect(() => assertPackChecksum('{"id":"fixture-award"}', "abc")).toThrow(
      "Award pack checksum does not match.",
    );
  });
});
