"use client";

import { useActionState } from "react";

import { submitStarterPackAction, type OfferStartState } from "@/app/offer/start/[token]/actions";
import { OfferPublicMessage } from "@/components/offer/offer-public-shell";
import { HrCheckbox, HrField, HrSelect, HrTextInput } from "@/components/hr/employees/form-fields";
import { MaskedTaxNumberField } from "@/components/hr/employees/masked-secret";
import { Button } from "@/components/ui/button";

const initialState: OfferStartState = { status: "idle" };

export function OfferStartClient({ token }: { token: string }) {
  const [state, action, pending] = useActionState(submitStarterPackAction, initialState);

  if (state.status === "saved") {
    return (
      <OfferPublicMessage
        description="We've saved your tax, super, and bank details. Your employer copies them onto your employee record when they confirm the hire. You can submit this form again before then if something needs correcting. You can close this page."
        title="Details saved"
      />
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input name="token" type="hidden" value={token} />
      <div className="grid gap-4 md:grid-cols-2">
        <HrField id="employmentBasis" label="Employment basis">
          <HrSelect id="employmentBasis" name="employmentBasis" required defaultValue="">
            <option value="">-- Select --</option>
            <option value="full_time">Full-time</option>
            <option value="part_time">Part-time</option>
            <option value="casual">Casual</option>
          </HrSelect>
        </HrField>
        <HrField
          hint="8 or 9 digits. Hidden until you choose Show."
          id="taxNumber"
          label="Tax File Number"
        >
          <MaskedTaxNumberField id="taxNumber" name="taxNumber" />
        </HrField>
        <HrField hint="6 digits, no spaces" id="bsb" label="BSB">
          <HrTextInput
            autoComplete="off"
            id="bsb"
            inputMode="numeric"
            maxLength={6}
            name="bsb"
            required
          />
        </HrField>
        <HrField id="bankAccountNumber" label="Account number">
          <HrTextInput
            autoComplete="off"
            id="bankAccountNumber"
            maxLength={20}
            name="bankAccountNumber"
            required
          />
        </HrField>
        <HrField id="superFundName" label="Super fund">
          <HrTextInput id="superFundName" maxLength={200} name="superFundName" required />
        </HrField>
        <HrField id="superUsi" label="Super fund USI">
          <HrTextInput autoComplete="off" id="superUsi" maxLength={20} name="superUsi" required />
        </HrField>
        <HrField id="superMemberNumber" label="Super member number">
          <HrTextInput
            autoComplete="off"
            id="superMemberNumber"
            maxLength={30}
            name="superMemberNumber"
            required
          />
        </HrField>
      </div>
      <div className="flex flex-wrap gap-6">
        <HrCheckbox
          id="taxFreeThreshold"
          label="Claims the tax-free threshold"
          name="taxFreeThreshold"
          value="true"
        />
        <HrCheckbox
          id="studyLoan"
          label="Has a study or training loan"
          name="studyLoan"
          value="true"
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Hirix HR saves these for your employer before your first day. Your pay rate is not set on
        this form.
      </p>
      {state.status === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : null}
      <Button disabled={pending} type="submit">
        {pending ? "Saving…" : "Save tax and super details"}
      </Button>
    </form>
  );
}
