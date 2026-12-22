"use client";

import { useActionState } from "react";

import {
  resendLetterSignatureAction,
  withdrawLetterSignatureAction,
  type SignatureActionState,
} from "@/app/(hr)/hr/letters/signatures/actions";
import { Button } from "@/components/ui/button";

const initial: SignatureActionState = {};

export function RequestActions({ requestId }: { requestId: string }) {
  const [resend, resendAction, resending] = useActionState(resendLetterSignatureAction, initial);
  const [withdraw, withdrawAction, withdrawing] = useActionState(
    withdrawLetterSignatureAction,
    initial,
  );
  const message = resend.error || resend.success || withdraw.error || withdraw.success;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <form action={resendAction}>
          <input name="requestId" type="hidden" value={requestId} />
          <Button disabled={resending} type="submit" variant="outline">
            {resending ? "Sending…" : "Send again"}
          </Button>
        </form>
        <form action={withdrawAction}>
          <input name="requestId" type="hidden" value={requestId} />
          <Button disabled={withdrawing} type="submit" variant="destructive">
            {withdrawing ? "Withdrawing…" : "Withdraw request"}
          </Button>
        </form>
      </div>
      {message ? (
        <p
          className={
            resend.error || withdraw.error
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
          role="status"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
