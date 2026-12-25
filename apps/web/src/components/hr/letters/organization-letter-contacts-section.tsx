"use client";

import { useActionState } from "react";

import {
  saveOrganizationLetterContactsAction,
  type LetterActionState,
} from "@/app/(hr)/hr/letters/actions";
import {
  HrField,
  HrFormMessage,
  HrPrimaryButton,
  HrTextInput,
} from "@/components/hr/employees/form-fields";
import { PortalSectionCard } from "@/components/portal/portal-section";

const initialState: LetterActionState = {};

export function OrganizationLetterContactsSection({
  companyEmail,
  companyPhone,
  companyAddress,
}: {
  companyEmail: string | null;
  companyPhone: string | null;
  companyAddress?: string | null;
}) {
  const [state, action, pending] = useActionState(saveOrganizationLetterContactsAction, initialState);

  return (
    <PortalSectionCard
      description="Used on letters and printed as the employer address on payslips."
      title="Company contact on letters"
    >
      <form action={action} className="space-y-4">
        <HrField id="company-email" label="Company email">
          <HrTextInput
            defaultValue={companyEmail ?? ""}
            id="company-email"
            name="companyEmail"
            placeholder="hr@company.com"
            type="email"
          />
        </HrField>
        <HrField id="company-phone" label="Company phone">
          <HrTextInput
            defaultValue={companyPhone ?? ""}
            id="company-phone"
            name="companyPhone"
            placeholder="+60 3 1234 5678"
          />
        </HrField>
        <HrField
          hint="Shown on employee payslips when the branch has no address of its own."
          id="company-address"
          label="Company address"
        >
          <HrTextInput
            defaultValue={companyAddress ?? ""}
            id="company-address"
            name="companyAddress"
            placeholder="No. 1, Jalan Example, 50000 Kuala Lumpur"
          />
        </HrField>
        <HrFormMessage error={state.error} success={state.success} />
        <HrPrimaryButton disabled={pending} type="submit">
          {pending ? "Saving…" : "Save contacts"}
        </HrPrimaryButton>
      </form>
    </PortalSectionCard>
  );
}
