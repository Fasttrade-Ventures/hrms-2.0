"use client";

import { useActionState } from "react";

import { updateOwnContactAction } from "@/app/(employee)/employee/profile/address/actions";
import { HrField, HrSelect, HrTextInput } from "@/components/hr/employees/form-fields";
import { Button } from "@/components/ui/button";

type ContactActionState = {
  error?: string;
  success?: string;
};

const initialState: ContactActionState = {};

export type ContactDetailsValues = {
  phone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
};

export function ContactDetailsForm({
  stateOptions,
  values,
}: {
  stateOptions: string[];
  values: ContactDetailsValues;
}) {
  const [state, action, pending] = useActionState(updateOwnContactAction, initialState);

  return (
    <form
      action={action}
      className="space-y-6 border border-[var(--border-primary)] bg-[var(--surface-card)] p-6"
    >
      <div>
        <h2 className="text-sm font-semibold text-[var(--foreground-primary)]">
          Update your contact details
        </h2>
        <p className="mt-1 text-sm text-[var(--foreground-secondary)]">
          Phone and address only. Tax, bank, super, and statutory numbers stay with HR.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <HrField id="phone" label="Phone">
          <HrTextInput
            autoComplete="tel"
            defaultValue={values.phone ?? ""}
            id="phone"
            maxLength={50}
            name="phone"
          />
        </HrField>
        <HrField id="addressLine1" label="Address line 1">
          <HrTextInput
            autoComplete="address-line1"
            defaultValue={values.addressLine1 ?? ""}
            id="addressLine1"
            maxLength={200}
            name="addressLine1"
          />
        </HrField>
        <HrField id="addressLine2" label="Address line 2">
          <HrTextInput
            autoComplete="address-line2"
            defaultValue={values.addressLine2 ?? ""}
            id="addressLine2"
            maxLength={200}
            name="addressLine2"
          />
        </HrField>
        <HrField id="city" label="City">
          <HrTextInput
            autoComplete="address-level2"
            defaultValue={values.city ?? ""}
            id="city"
            maxLength={100}
            name="city"
          />
        </HrField>
        <HrField id="state" label="State">
          <HrSelect
            autoComplete="address-level1"
            defaultValue={values.state ?? ""}
            id="state"
            name="state"
          >
            <option value="">-- Select --</option>
            {stateOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </HrSelect>
        </HrField>
        <HrField id="postcode" label="Postcode">
          <HrTextInput
            autoComplete="postal-code"
            defaultValue={values.postcode ?? ""}
            id="postcode"
            maxLength={20}
            name="postcode"
          />
        </HrField>
      </div>

      <div className="space-y-2 border-t border-[var(--border-primary)] pt-4">
        {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
        {state.success ? <p className="text-sm text-green-600">{state.success}</p> : null}
        <Button disabled={pending} type="submit">
          {pending ? "Saving…" : "Save contact details"}
        </Button>
      </div>
    </form>
  );
}
