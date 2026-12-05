"use server";

import {
  acknowledgePolicy as acknowledgePolicyService,
  publishPolicy as publishPolicyService,
} from "@/lib/policies/service";

export async function publishPolicy(formData: FormData): Promise<void> {
  return publishPolicyService(formData);
}

export async function acknowledgePolicy(formData: FormData): Promise<void> {
  return acknowledgePolicyService(formData);
}

export type PolicyAckFormState = { status: "idle" } | { status: "acknowledged" } | { status: "error"; error: string };

export async function acknowledgeSignedPolicyAction(
  _prev: PolicyAckFormState,
  formData: FormData,
): Promise<PolicyAckFormState> {
  try {
    await acknowledgePolicyService(formData);
    return { status: "acknowledged" };
  } catch (error) {
    return {
      status: "error",
      error: error instanceof Error ? error.message : "Could not acknowledge this policy.",
    };
  }
}
