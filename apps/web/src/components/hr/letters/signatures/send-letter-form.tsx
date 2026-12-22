"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  sendLetterForSignatureAction,
  type SignatureActionState,
} from "@/app/(hr)/hr/letters/signatures/actions";
import { HrField, HrSelect, HrTextarea } from "@/components/hr/employees/form-fields";
import { Button } from "@/components/ui/button";

const initial: SignatureActionState = {};

export type SendTemplateOption = { id: string; name: string };
export type SendEmployeeOption = { id: string; full_name: string; employee_number: string };

export function SendLetterForm({
  templates,
  employees,
  disabled,
}: {
  templates: SendTemplateOption[];
  employees: SendEmployeeOption[];
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(sendLetterForSignatureAction, initial);

  return (
    <form action={action} className="grid gap-5 max-w-2xl">
      <HrField id="letter-template" label="Letter">
        <HrSelect defaultValue="" id="letter-template" name="templateId" required>
          <option disabled value="">
            Choose a letter
          </option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name}
            </option>
          ))}
        </HrSelect>
      </HrField>
      <HrField id="letter-employee" label="Employee">
        <HrSelect defaultValue="" id="letter-employee" name="employeeId" required>
          <option disabled value="">
            Choose an employee
          </option>
          {employees.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.full_name} ({employee.employee_number})
            </option>
          ))}
        </HrSelect>
      </HrField>
      <HrField
        hint="Fills the {{details}} merge tag in the letter, for example the reason for a warning. It is stored with the signed record."
        id="letter-details"
        label="Details (optional)"
      >
        <HrTextarea id="letter-details" maxLength={2000} name="details" />
      </HrField>
      {state.error ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <Button disabled={disabled || pending || templates.length === 0} type="submit">
          {pending ? "Sending…" : "Send for signature"}
        </Button>
        <Link className="text-sm text-muted-foreground underline" href="/hr/letters/signatures">
          Cancel
        </Link>
      </div>
    </form>
  );
}
