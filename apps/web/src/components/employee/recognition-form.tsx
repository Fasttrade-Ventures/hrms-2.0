"use client";

import { useActionState, useEffect, useRef } from "react";

import {
  postRecognitionAction,
  type RecognitionActionState,
} from "@/app/(employee)/employee/dashboard/actions";
import {
  HrField,
  HrFormMessage,
  HrPrimaryButton,
  HrSelect,
  HrTextarea,
} from "@/components/hr/employees/form-fields";

import type { RecognitionColleague } from "@/lib/employee/recognition";

const initialState: RecognitionActionState = {};

export function RecognitionForm({
  colleagues,
  colleaguesUnavailable = false,
}: {
  colleagues: RecognitionColleague[];
  colleaguesUnavailable?: boolean;
}) {
  const [state, action, pending] = useActionState(postRecognitionAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  if (colleaguesUnavailable) {
    return (
      <p className="text-sm text-[var(--foreground-muted)]">
        Colleagues could not be loaded. Refresh and try again.
      </p>
    );
  }

  if (!colleagues.length) {
    return (
      <p className="text-sm text-[var(--foreground-muted)]">
        No other active employees in your organisation.
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3" ref={formRef}>
      <HrField id="recognition-colleague" label="Colleague">
        <HrSelect id="recognition-colleague" name="toEmployeeId" required defaultValue="">
          <option value="" disabled>
            Choose a colleague
          </option>
          {colleagues.map((colleague) => (
            <option key={colleague.id} value={colleague.id}>
              {colleague.employeeNumber
                ? `${colleague.fullName} · ${colleague.employeeNumber}`
                : colleague.fullName}
            </option>
          ))}
        </HrSelect>
      </HrField>
      <HrField
        hint="500 characters. A manager note is one you send to someone who reports to you."
        id="recognition-body"
        label="Note"
      >
        <HrTextarea
          id="recognition-body"
          maxLength={500}
          name="body"
          placeholder="What did they do?"
          required
          rows={3}
        />
      </HrField>
      <HrFormMessage error={state.error} success={state.success} />
      <HrPrimaryButton disabled={pending} type="submit">
        {pending ? "Sending…" : "Send recognition"}
      </HrPrimaryButton>
    </form>
  );
}
