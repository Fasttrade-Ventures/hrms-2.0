import { isSaasMode } from "@hrms/platform";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthCardHeader, AuthGhostButton } from "@/components/auth/auth-primitives";
import { AuthShell } from "@/components/auth/auth-shell";
import { readSignupToken } from "@/lib/auth/signup-token";

import { ConfirmForm } from "./confirm-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

export default async function ConfirmSignupPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  if (!isSaasMode()) redirect("/auth/register");

  const { token } = await searchParams;
  const details = typeof token === "string" ? readSignupToken(token) : null;

  if (!details || typeof token !== "string") {
    return (
      <AuthShell
        brand={{
          headline: "Get a\nnew link.",
          subhead: "Confirmation links work for 24 hours. Nothing was created with this one.",
          centered: true,
        }}
      >
        <AuthCardHeader
          subtitle="It may have expired, or part of it was cut off when it was copied."
          title="This link doesn't work"
        />
        <AuthGhostButton href="/auth/register">Register again</AuthGhostButton>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      brand={{
        headline: "Email confirmed.\nOne step left.",
        subhead: "Create a password and we'll set up your company and open the owner dashboard.",
        inviteMeta: {
          organizationLabel: "YOUR COMPANY",
          organizationName: details.company,
          roleLabel: "You're the organization owner",
        },
      }}
    >
      <ConfirmForm company={details.company} email={details.email} token={token} />
    </AuthShell>
  );
}
