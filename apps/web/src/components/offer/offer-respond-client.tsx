"use client";

import { useActionState } from "react";

import { respondToOfferAction, type OfferRespondState } from "@/app/offer/respond/[token]/actions";
import { Button } from "@/components/ui/button";
import { OfferPublicMessage } from "@/components/offer/offer-public-shell";

const initialState: OfferRespondState = { status: "idle" };

export function OfferRespondClient({
  token,
  preselect,
}: {
  token: string;
  preselect: "accept" | "reject" | null;
}) {
  const [state, action, pending] = useActionState(respondToOfferAction, initialState);

  if (state.status === "accepted") {
    const description = state.starterPath
      ? "Congratulations. Sign your employment agreement, then enter your tax, super, and bank details. You do not need an employee login. If the sign link stops working, use the one in the agreement email."
      : state.agreementEmailed
        ? "Congratulations! We've emailed your employment agreement with a link to upload the signed copy."
        : "Congratulations! The hiring team will send your employment agreement shortly.";

    return (
      <div className="space-y-4">
        <OfferPublicMessage description={description} title="Offer accepted" />
        {state.signPath || state.starterPath ? (
          <nav aria-label="Next steps" className="flex flex-col gap-3 text-sm">
            {state.signPath ? (
              <a className="font-medium text-primary underline" href={state.signPath}>
                Sign your employment agreement
              </a>
            ) : null}
            {state.starterPath ? (
              <a className="font-medium text-primary underline" href={state.starterPath}>
                Enter tax, super, and bank details
              </a>
            ) : null}
          </nav>
        ) : null}
      </div>
    );
  }

  if (state.status === "declined") {
    return (
      <OfferPublicMessage
        description="We've recorded that you declined this offer. Thank you for your time."
        title="Offer declined"
      />
    );
  }

  return (
    <form action={action} className="space-y-3">
      <input name="token" type="hidden" value={token} />
      {preselect ? (
        <p className="text-sm text-muted-foreground">
          You opened the {preselect === "accept" ? "accept" : "decline"} link. Please confirm your
          choice below.
        </p>
      ) : null}
      {state.status === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending}
          name="decision"
          type="submit"
          value="accept"
          variant={preselect === "reject" ? "outline" : "default"}
        >
          Accept offer
        </Button>
        <Button
          disabled={pending}
          name="decision"
          type="submit"
          value="reject"
          variant={preselect === "reject" ? "default" : "outline"}
        >
          Decline offer
        </Button>
      </div>
    </form>
  );
}
