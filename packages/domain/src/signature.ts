export type SignatureRecord = {
  signerName: string;
  signedAt: string;
  documentSha256: string;
};

const SHA256_HEX = /^[0-9a-fA-F]{64}$/;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T/;

export function signatureRecord(input: {
  signerName: string;
  signedAt: string;
  documentSha256: string;
}): SignatureRecord {
  const signerName = input.signerName.trim();
  if (!signerName) throw new Error("Signer name is required.");
  if (!ISO_TIMESTAMP.test(input.signedAt)) throw new Error("signedAt must be an ISO timestamp.");
  if (!SHA256_HEX.test(input.documentSha256)) {
    throw new Error("Signature hash must be a sha256 hex string.");
  }

  return {
    signerName,
    signedAt: input.signedAt,
    documentSha256: input.documentSha256.toLowerCase(),
  };
}
