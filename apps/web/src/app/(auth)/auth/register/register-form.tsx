"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";

import { AuthError } from "@/components/auth/auth-icons";
import {
  AuthCardHeader,
  AuthGhostButton,
  AuthPrimaryButton,
  AuthTextField,
} from "@/components/auth/auth-primitives";
import {
  requestSignupAction,
  type RegisterState,
} from "@/app/(auth)/auth/register/actions";
import { BILLING_PLAN_OPTIONS, formatRinggitFromSen } from "@/lib/billing/plans";

const initialState: RegisterState = {};

export function RegisterForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(requestSignupAction, initialState);
  const [editing, setEditing] = useState<RegisterState | null>(null);
  const details = state.details;

  if (state.sent && details && editing !== state) {
    return (
      <>
        <AuthCardHeader
          subtitle={`We sent a link to ${details.email}. Open it to create a password and finish setting up ${details.company}.`}
          title="Check your email"
        />
        <p className="text-sm leading-relaxed text-[#566a5f]" role="status">
          The link works for 24 hours. If it hasn&apos;t arrived in a few minutes, check your spam folder.
        </p>
        <AuthGhostButton onClick={() => setEditing(state)} type="button">
          Change details or send again
        </AuthGhostButton>
      </>
    );
  }

  return (
    <>
      <AuthCardHeader
        subtitle="14-day Professional trial · pay with Stripe when ready"
        title="Register organization"
      />

      <form action={formAction} className="space-y-4">
        <AuthTextField autoComplete="organization" defaultValue={details?.company} id="company" label="Company name" name="company" required />
        <AuthTextField autoComplete="name" defaultValue={details?.fullName} id="fullName" label="Your full name" name="fullName" required />
        <AuthTextField
          autoComplete="email"
          defaultValue={details?.email}
          id="email"
          label="Work email"
          name="email"
          required
          type="email"
        />

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Plan</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {BILLING_PLAN_OPTIONS.map((plan) => (
              <label
                className="flex cursor-pointer flex-col rounded-[var(--radius-md)] border border-[var(--border-primary)] p-3 text-sm has-[:checked]:border-[var(--accent-primary)]"
                key={plan.tier}
              >
                <input
                  className="sr-only"
                  defaultChecked={plan.tier === (details?.planTier ?? "professional")}
                  name="planTier"
                  type="radio"
                  value={plan.tier}
                />
                <span className="font-medium">{plan.name}</span>
                <span className="text-[var(--foreground-muted)]">
                  {formatRinggitFromSen(plan.baseAmountSenMonthly)}/mo
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Billing interval</legend>
          <div className="flex gap-3 text-sm">
            <label className="flex items-center gap-2">
              <input defaultChecked={details?.billingInterval !== "year"} name="billingInterval" type="radio" value="month" />
              Monthly
            </label>
            <label className="flex items-center gap-2">
              <input defaultChecked={details?.billingInterval === "year"} name="billingInterval" type="radio" value="year" />
              Annual (2 months free)
            </label>
          </div>
        </fieldset>

        {state.error ? (
          <div role="alert">
            <AuthError>{state.error}</AuthError>
          </div>
        ) : null}

        <AuthPrimaryButton disabled={pending} type="submit">
          {pending ? "Sending link…" : "Start 14-day trial"}
        </AuthPrimaryButton>

        <AuthGhostButton onClick={() => router.push("/auth/login")} type="button">
          Back to sign in
        </AuthGhostButton>
      </form>
    </>
  );
}
