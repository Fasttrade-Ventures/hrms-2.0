import { sendSignupConfirmationEmail, type ProductTier } from "@hrms/platform";

import { createSignupToken, SIGNUP_LINK_HOURS, type SignupDetails } from "@/lib/auth/signup-token";
import { checkRateLimitDurable } from "@/lib/rate-limit";

export type SignupRequestResult = { ok: true } | { ok: false; status: number; error: string };

export function parseSignupDetails(input: Record<string, unknown>): SignupDetails {
  const text = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 200) : "");
  const tier = text(input.planTier);
  return {
    company: text(input.company),
    fullName: text(input.fullName),
    email: text(input.email).toLowerCase(),
    planTier: (["core", "professional", "enterprise"].includes(tier) ? tier : "professional") as ProductTier,
    billingInterval: text(input.billingInterval) === "year" ? "year" : "month",
  };
}

/** Emails a confirmation link. Nothing is saved until the owner opens it and sets a password. */
export async function requestSignup(details: SignupDetails, ip: string): Promise<SignupRequestResult> {
  if (!details.company || !details.fullName || !details.email) {
    return { ok: false, status: 400, error: "Enter your company name, full name and work email." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) {
    return { ok: false, status: 400, error: "Enter a valid email address." };
  }

  const byIp = await checkRateLimitDurable(`register:${ip}`, 5, 60_000, 3_000);
  if (!byIp.allowed) {
    return {
      ok: false,
      status: 429,
      error: `Too many registration attempts. Try again in ${byIp.retryAfterSeconds} seconds.`,
    };
  }
  // Stops the form from being used to flood someone else's inbox.
  const byEmail = await checkRateLimitDurable(`register-email:${details.email}`, 3, 3_600_000);
  if (!byEmail.allowed) {
    const minutes = Math.ceil(byEmail.retryAfterSeconds / 60);
    return {
      ok: false,
      status: 429,
      error: `We've already sent 3 links to this address. Check your spam folder, or try again in ${minutes} minutes.`,
    };
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  const confirmationLink = `${siteUrl}/auth/register/confirm?token=${createSignupToken(details)}`;
  const mail = await sendSignupConfirmationEmail({
    to: details.email,
    confirmationLink,
    validHours: SIGNUP_LINK_HOURS,
  });

  if (!mail.sent) {
    if (mail.reason === "not_configured" && process.env.NODE_ENV !== "production") {
      console.info(`[signup] Email is not configured. Confirmation link: ${confirmationLink}`);
      return { ok: true };
    }
    console.error("[signup] Confirmation email failed:", mail.reason, mail.detail ?? "");
    return { ok: false, status: 502, error: "We couldn't send the confirmation email. Try again in a few minutes." };
  }

  return { ok: true };
}
