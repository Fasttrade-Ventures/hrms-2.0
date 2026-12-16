"use client";

import { useActionState } from "react";

import {
  createBenefitAction,
  setBenefitActiveAction,
  type BenefitActionState,
} from "@/app/(hr)/hr/benefits/actions";
import type { BenefitRecord } from "@/lib/benefits/service";
import {
  HrCheckbox,
  HrField,
  HrTextarea,
  HrTextInput,
} from "@/components/hr/employees/form-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const initialState: BenefitActionState = {};

export function BenefitsEditor({ benefits }: { benefits: BenefitRecord[] }) {
  const [state, action, pending] = useActionState(createBenefitAction, initialState);

  return (
    <div className="space-y-6">
      <form
        action={action}
        className="space-y-4 border border-[var(--border-primary)] bg-[var(--surface-card)] p-6"
      >
        <div>
          <h2 className="text-sm font-semibold text-[var(--foreground-primary)]">Add a benefit</h2>
          <p className="mt-1 text-sm text-[var(--foreground-secondary)]">
            Staff see active offers on their Benefits page. The discount is shown as text.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <HrField id="title" label="Title">
            <HrTextInput id="title" maxLength={120} name="title" required />
          </HrField>
          <HrField id="discountText" label="Discount">
            <HrTextInput
              id="discountText"
              maxLength={200}
              name="discountText"
              placeholder="10% off"
            />
          </HrField>
          <div className="md:col-span-2">
            <HrField id="description" label="Description">
              <HrTextarea id="description" maxLength={1000} name="description" />
            </HrField>
          </div>
          <HrField hint="Optional. Use a full https:// link." id="url" label="Link">
            <HrTextInput
              id="url"
              inputMode="url"
              maxLength={2000}
              name="url"
              placeholder="https://"
            />
          </HrField>
          <div className="flex items-end">
            <HrCheckbox
              defaultChecked
              id="active"
              label="Visible to staff"
              name="active"
              value="true"
            />
          </div>
        </div>
        {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
        <Button disabled={pending} type="submit">
          {pending ? "Saving…" : "Add benefit"}
        </Button>
      </form>

      {benefits.length === 0 ? (
        <p className="text-sm text-[var(--foreground-secondary)]">No benefits yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--border-primary)] border border-[var(--border-primary)] bg-[var(--surface-card)]">
          {benefits.map((benefit) => (
            <li
              className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
              key={benefit.id}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-[var(--foreground-primary)]">{benefit.title}</p>
                  <Badge variant={benefit.active ? "success" : "inactive"}>
                    {benefit.active ? "Visible" : "Hidden"}
                  </Badge>
                </div>
                {benefit.discountText ? (
                  <p className="text-sm text-[var(--foreground-secondary)]">
                    {benefit.discountText}
                  </p>
                ) : null}
                {benefit.description ? (
                  <p className="text-sm text-[var(--foreground-muted)]">{benefit.description}</p>
                ) : null}
              </div>
              <form action={setBenefitActiveAction}>
                <input name="id" type="hidden" value={benefit.id} />
                <input name="active" type="hidden" value={benefit.active ? "false" : "true"} />
                <Button type="submit" variant="outline">
                  {benefit.active ? "Hide from staff" : "Show to staff"}
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
