"use client";

import { useActionState } from "react";

import {
  confirmSignupAction,
  type ConfirmSignupState,
} from "@/app/(auth)/auth/register/actions";
import { AuthError } from "@/components/auth/auth-icons";
import {
  AuthCardHeader,
  AuthGhostButton,
  AuthPrimaryButton,
  AuthTextField,
} from "@/components/auth/auth-primitives";
import { AuthPasswordField } from "@/components/auth/auth-password-field";

const initialState: ConfirmSignupState = {};

export function ConfirmForm({ company, email, token }: { company: string; email: string; token: string }) {
  const [state, formAction, pending] = useActionState(confirmSignupAction, initialState);

  return (
    <>
      <AuthCardHeader subtitle={`This creates ${company} and signs you in.`} title="Choose a password" />

      <form action={formAction} className="space-y-4">
        <input name="token" type="hidden" value={token} />
        <AuthTextField autoComplete="username" defaultValue={email} id="email" label="Work email" muted readOnly />
        <div className="space-y-2">
          <AuthPasswordField autoComplete="new-password" id="password" label="Password" name="password" required />
          <p className="text-[13px] text-[#566a5f]">At least 8 characters.</p>
        </div>

        {state.error ? (
          <div role="alert">
            <AuthError>{state.error}</AuthError>
          </div>
        ) : null}

        {state.accountExists ? (
          <AuthGhostButton href="/auth/login">Go to sign in</AuthGhostButton>
        ) : (
          <AuthPrimaryButton disabled={pending} type="submit">
            {pending ? "Creating company…" : "Create company"}
          </AuthPrimaryButton>
        )}
      </form>
    </>
  );
}
