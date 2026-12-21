"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";

import {
  SignatureCanvas,
  type SignatureCanvasHandle,
} from "@/components/signature/signature-canvas";
import { Button } from "@/components/ui/button";
import { acknowledgeSignedPolicyAction, type PolicyAckFormState } from "@/lib/policies/actions";

const initialState: PolicyAckFormState = { status: "idle" };

export function PolicyAcknowledgeForm({
  policyId,
  requiresSignature = true,
}: {
  policyId: string;
  requiresSignature?: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(acknowledgeSignedPolicyAction, initialState);
  const signatureRef = useRef<SignatureCanvasHandle>(null);

  useEffect(() => {
    if (state.status === "acknowledged") router.refresh();
  }, [router, state.status]);

  if (state.status === "acknowledged") {
    return <p className="text-sm text-muted-foreground">You have acknowledged this version.</p>;
  }

  return (
    <form
      action={async (formData) => {
        const signature = await signatureRef.current?.toPngFile();
        if (signature) formData.set("signature", signature);
        await action(formData);
      }}
      className="w-full space-y-3"
    >
      <input name="policyId" type="hidden" value={policyId} />
      {requiresSignature && (
        <>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor={`signer-${policyId}`}>
              Your name
            </label>
            <input
              autoComplete="name"
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              id={`signer-${policyId}`}
              name="signerName"
              type="text"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor={`signature-${policyId}`}>
              Draw your signature
            </label>
            <SignatureCanvas id={`signature-${policyId}`} ref={signatureRef} />
            <p className="text-xs text-muted-foreground">
              Signature image must be 500 KB or smaller.
            </p>
          </div>
        </>
      )}
      {state.status === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : null}
      <Button disabled={pending} type="submit">
        {pending
          ? "Saving…"
          : requiresSignature
            ? "Sign and acknowledge"
            : "I have read this version"}
      </Button>
    </form>
  );
}
