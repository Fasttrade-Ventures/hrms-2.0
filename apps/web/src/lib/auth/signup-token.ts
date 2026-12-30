import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

import type { ProductTier } from "@hrms/platform";

import type { BillingInterval } from "@/lib/billing/plans";

export type SignupDetails = {
  company: string;
  fullName: string;
  email: string;
  planTier: ProductTier;
  billingInterval: BillingInterval;
};

export const SIGNUP_LINK_HOURS = 24;

function signupKey(): Buffer {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  return createHmac("sha256", secret).update("signup-email-confirmation").digest();
}

/** Encrypted, not just signed: the link ends up in server logs and carries personal details. */
export function createSignupToken(details: SignupDetails, now = Date.now()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", signupKey(), iv);
  const payload = JSON.stringify({ ...details, expiresAt: now + SIGNUP_LINK_HOURS * 3_600_000 });
  const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function readSignupToken(token: string, now = Date.now()): SignupDetails | null {
  const key = signupKey();
  try {
    const bytes = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(bytes.subarray(12, 28));
    const payload = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
    const { expiresAt, ...details } = JSON.parse(payload.toString("utf8")) as SignupDetails & {
      expiresAt: number;
    };
    return expiresAt > now ? details : null;
  } catch {
    return null;
  }
}
