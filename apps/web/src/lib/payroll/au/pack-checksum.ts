import { createHash } from "node:crypto";

export function assertPackChecksum(body: string, checksum: string): void {
  const actual = createHash("sha256").update(body).digest("hex");
  if (actual !== checksum) throw new Error("Award pack checksum does not match.");
}
