"use server";

import { redirect } from "next/navigation";
import { isSaasMode } from "@hrms/platform";

import { logAuthEvent } from "@/lib/audit/log-auth-event";
import { getClientIp } from "@/lib/auth/client-ip";
import { setActiveOrganizationCookie } from "@/lib/auth/organization-context";
import { parseSignupDetails, requestSignup } from "@/lib/auth/signup";
import { readSignupToken, type SignupDetails } from "@/lib/auth/signup-token";
import { createSubscriptionOnRegister } from "@/lib/billing/subscriptions";
import { provisionTenant } from "@/lib/platform/provision-tenant";
import { checkRateLimitDurable } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type RegisterState = {
  error?: string;
  sent?: boolean;
  details?: SignupDetails;
};

const DISABLED = "Registration is disabled in standalone mode.";

export async function requestSignupAction(
  _prev: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  if (!isSaasMode()) return { error: DISABLED };

  const details = parseSignupDetails(Object.fromEntries(formData));
  const result = await requestSignup(details, await getClientIp());
  return result.ok ? { sent: true, details } : { error: result.error, details };
}

export type ConfirmSignupState = { error?: string; accountExists?: boolean };

export async function confirmSignupAction(
  _prev: ConfirmSignupState,
  formData: FormData,
): Promise<ConfirmSignupState> {
  if (!isSaasMode()) return { error: DISABLED };

  const details = readSignupToken(String(formData.get("token") ?? ""));
  if (!details) return { error: "This link has expired. Register again to get a new one." };

  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  const limited = await checkRateLimitDurable(`register-confirm:${details.email}`, 5, 600_000, 3_000);
  if (!limited.allowed) {
    return { error: `Too many attempts. Try again in ${limited.retryAfterSeconds} seconds.` };
  }

  const { company, fullName, email, planTier, billingInterval } = details;
  let organizationId: string;
  try {
    const result = await provisionTenant(createAdminClient(), {
      company,
      fullName,
      email,
      password,
      productTier: planTier,
    });
    organizationId = result.organizationId;

    await createSubscriptionOnRegister({
      organizationId,
      ownerEmail: email,
      planTier,
      billingInterval,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Registration failed.";
    if (/already been registered/i.test(message)) {
      return { error: "This email already has an account.", accountExists: true };
    }
    return { error: message };
  }

  const supabase = await createClient();
  const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) {
    return { error: "Your company was created, but we couldn't sign you in.", accountExists: true };
  }

  await setActiveOrganizationCookie(organizationId);

  await logAuthEvent({
    action: "auth.register.succeeded",
    actorUserId: data.user?.id,
    organizationId,
    email,
    metadata: { company, planTier, billingInterval },
  });

  redirect("/owner/dashboard");
}
