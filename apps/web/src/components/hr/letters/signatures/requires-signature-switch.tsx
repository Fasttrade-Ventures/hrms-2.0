"use client";

import { useActionState, useRef } from "react";

import {
  setLetterRequiresSignatureAction,
  type SignatureActionState,
} from "@/app/(hr)/hr/letters/signatures/actions";

const initial: SignatureActionState = {};

/** Unchecked boxes are not submitted, so the server reads a missing value as "off". */
export function RequiresSignatureSwitch({
  templateId,
  checked,
}: {
  templateId: string;
  checked: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(setLetterRequiresSignatureAction, initial);

  return (
    <form action={action} className="flex flex-col items-end gap-1" ref={form}>
      <input name="templateId" type="hidden" value={templateId} />
      <label className="inline-flex items-center gap-2 text-sm">
        <input
          defaultChecked={checked}
          disabled={pending}
          name="requiresSignature"
          onChange={() => form.current?.requestSubmit()}
          type="checkbox"
          value="true"
        />
        <span>{pending ? "Saving…" : checked ? "On" : "Off"}</span>
      </label>
      {state.error ? (
        <p className="text-xs text-destructive" role="alert">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
