"use client";

import { useActionState, useRef, useState } from "react";

import {
  SignatureCanvas,
  type SignatureCanvasHandle,
} from "@/components/signature/signature-canvas";
import { LETTER_SIGN_INITIAL, type LetterSignState } from "@/lib/letters/signature-state";

import "./letters.css";

type SignAction = (prev: LetterSignState, formData: FormData) => Promise<LetterSignState>;

export function LetterSignForm({
  action,
  hiddenName,
  hiddenValue,
  defaultName,
  submitLabel = "Sign letter",
}: {
  action: SignAction;
  hiddenName: string;
  hiddenValue: string;
  defaultName: string;
  submitLabel?: string;
}) {
  const canvas = useRef<SignatureCanvasHandle>(null);
  const [agreed, setAgreed] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(action, LETTER_SIGN_INITIAL);

  if (state.status === "signed") {
    return (
      <div className="letter-signed" role="status">
        <strong>Signed.</strong>
        <p>
          Thank you. A signed copy with your signature is now in your documents. Signed on{" "}
          {new Date(state.signedAt).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" })}.
        </p>
      </div>
    );
  }

  return (
    <form
      action={async (formData) => {
        setClientError(null);
        const signature = await canvas.current?.toPngFile();
        if (!signature) {
          setClientError("Draw your signature to sign.");
          return;
        }
        formData.set("signature", signature);
        formAction(formData);
      }}
      className="letter-sign-form"
    >
      <input name={hiddenName} type="hidden" value={hiddenValue} />
      <label className="letter-sign-field">
        <span>Full name</span>
        <input
          autoComplete="name"
          defaultValue={defaultName}
          name="signerName"
          required
          type="text"
        />
      </label>
      <div className="letter-sign-field">
        <span>Draw your signature</span>
        <SignatureCanvas id="letter-signature" ref={canvas} />
      </div>
      <label className="letter-sign-consent">
        <input
          checked={agreed}
          name="consent"
          onChange={(event) => setAgreed(event.target.checked)}
          type="checkbox"
        />
        <span>
          I have read this letter. My drawn signature and typed name are my electronic signature.
        </span>
      </label>
      {clientError || (state.status === "error" && state.error) ? (
        <p className="letter-sign-error" role="alert">
          {clientError ?? (state.status === "error" ? state.error : "")}
        </p>
      ) : null}
      <div className="letter-sign-actions">
        <button className="letter-sign-submit" disabled={pending || !agreed} type="submit">
          {pending ? "Signing…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
