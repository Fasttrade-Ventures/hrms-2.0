import { AuthShell } from "@/components/auth/auth-shell";
import {
  AuthCardHeader,
  AuthGhostButton,
} from "@/components/auth/auth-primitives";
import { isSaasMode } from "@hrms/platform";

import { RegisterForm } from "./register-form";

export const dynamic = "force-dynamic";

const saasBrand = {
  headline: "Create your\norganization.",
  subhead:
    "You become the Organization Owner. Invite HR admins, managers, and employees after setup.",
  features: [
    "Enter your company details and pick a plan",
    "Confirm your work email",
    "Choose a password and invite your HR team",
  ],
} as const;

export default function RegisterPage() {
  if (!isSaasMode()) {
    return (
      <AuthShell
        brand={{
          headline: "Organization\nregistration",
          subhead:
            "Self-service registration is not available in standalone mode. Your HR administrator creates employee accounts.",
          centered: true,
        }}
      >
        <AuthCardHeader
          subtitle="Ask your HR administrator for an invitation, then activate your account from the email link."
          title="Invite only"
        />
        <AuthGhostButton href="/auth/login">Back to sign in</AuthGhostButton>
      </AuthShell>
    );
  }

  return (
    <AuthShell brand={saasBrand}>
      <RegisterForm />
    </AuthShell>
  );
}
