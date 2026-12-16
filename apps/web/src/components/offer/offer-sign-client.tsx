"use client";

import { useActionState, useRef } from "react";

import {
  uploadSignedAgreementAction,
  type OfferSignState,
} from "@/app/offer/sign/[token]/actions";
import { OfferPublicMessage } from "@/components/offer/offer-public-shell";
import { SignatureCanvas, type SignatureCanvasHandle } from "@/components/signature/signature-canvas";
import { Button } from "@/components/ui/button";

const initialState: OfferSignState = { status: "idle" };

export function OfferSignClient({ token }: { token: string }) {
  const [state, action, pending] = useActionState(uploadSignedAgreementAction, initialState);
  const signatureRef = useRef<SignatureCanvasHandle>(null);

  if (state.status === "uploaded") {
    return (
      <OfferPublicMessage
        description="We've received your signed agreement. The hiring team will confirm next steps with you. You can close this page."
        title="Thank you"
      />
    );
  }

  return (
    <form
      action={async (formData) => {
        const signature = await signatureRef.current?.toPngFile();
        if (signature) formData.set("signature", signature);
        await action(formData);
      }}
      className="space-y-3"
    >
      <input name="token" type="hidden" value={token} />
      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="signer-name">
          Your name
        </label>
        <input
          autoComplete="name"
          className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
          id="signer-name"
          name="signerName"
          type="text"
        />
        <p className="text-xs text-muted-foreground">Required when you draw a signature.</p>
      </div>
      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="signature-canvas">
          Draw your signature
        </label>
        <SignatureCanvas id="signature-canvas" ref={signatureRef} />
      </div>
      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="signed-file">
          Or upload a signed agreement
        </label>
        <input
          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
          className="block w-full text-sm"
          id="signed-file"
          name="file"
          type="file"
        />
        <p className="text-xs text-muted-foreground">
          PDF preferred. Max 10 MB. A drawn signature must be 500 KB or smaller.
        </p>
      </div>
      {state.status === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : null}
      <Button disabled={pending} type="submit">
        {pending ? "Submitting…" : "Submit signed agreement"}
      </Button>
    </form>
  );
}
