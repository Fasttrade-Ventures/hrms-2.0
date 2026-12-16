import { createHash } from "node:crypto";

import { signatureRecord, type SignatureRecord } from "@hrms/domain";

export const SIGNATURE_IMAGE_MAX_BYTES = 500 * 1024;

/** Hash a drawn PNG and return a file the existing upload path can store. */
export async function readSignaturePng(
  file: File,
  signerName: string,
): Promise<{ record: SignatureRecord; file: File }> {
  if (file.size > SIGNATURE_IMAGE_MAX_BYTES) {
    throw new Error("Signature image must be 500 KB or smaller.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const documentSha256 = createHash("sha256").update(bytes).digest("hex");
  return {
    record: signatureRecord({
      signerName,
      signedAt: new Date().toISOString(),
      documentSha256,
    }),
    file: new File([bytes], "signature.png", { type: "image/png" }),
  };
}
