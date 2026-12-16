"use client";

import { useActionState } from "react";

import { applyForJobAction, type CareersApplyState } from "@/app/careers/[orgSlug]/actions";
import {
  HrField,
  HrFormMessage,
  HrPrimaryButton,
  HrTextInput,
} from "@/components/hr/employees/form-fields";

const initialState: CareersApplyState = {};

export function CareersApplyForm({
  orgSlug,
  requisitionId,
}: {
  orgSlug: string;
  requisitionId: string;
}) {
  const [state, action, pending] = useActionState(applyForJobAction, initialState);
  const nameId = `${requisitionId}-full-name`;
  const emailId = `${requisitionId}-email`;
  const phoneId = `${requisitionId}-phone`;

  if (state.success) {
    return (
      <p className="text-sm text-foreground" role="status">
        {state.success}
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-4">
      <input name="orgSlug" type="hidden" value={orgSlug} />
      <input name="requisitionId" type="hidden" value={requisitionId} />
      <HrField id={nameId} label="Full name">
        <HrTextInput autoComplete="name" id={nameId} name="full_name" required />
      </HrField>
      <HrField id={emailId} label="Email">
        <HrTextInput autoComplete="email" id={emailId} name="email" required type="email" />
      </HrField>
      <HrField id={phoneId} label="Phone">
        <HrTextInput autoComplete="tel" id={phoneId} name="phone" type="tel" />
      </HrField>
      <HrFormMessage error={state.error} />
      <HrPrimaryButton disabled={pending} type="submit">
        {pending ? "Sending…" : "Apply"}
      </HrPrimaryButton>
    </form>
  );
}
