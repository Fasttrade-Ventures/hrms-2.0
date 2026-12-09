"use client";

import { useActionState } from "react";

import { uploadPaygScheduleAction, type HrActionState } from "@/app/(hr)/hr/payroll/actions";
import { Button } from "@/components/ui/button";

const initialState: HrActionState = {};

/** Loads a company PAYG schedule. Shown only for Australian payroll. Hirix does not lodge it. */
export function PaygScheduleUploadForm() {
  const [state, action, pending] = useActionState(uploadPaygScheduleAction, initialState);

  return (
    <form action={action} className="flex flex-wrap items-end gap-4 rounded-lg border p-4">
      <div className="space-y-1">
        <label className="text-sm font-medium" htmlFor="payg-schedule-file">
          PAYG schedule JSON
        </label>
        <input
          accept="application/json,.json"
          className="block h-8 text-sm"
          id="payg-schedule-file"
          name="schedule"
          required
          type="file"
        />
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium" htmlFor="payg-schedule-checksum">
          SHA-256 checksum
        </label>
        <input
          autoComplete="off"
          className="block h-8 w-72 rounded-lg border px-2 font-mono text-sm"
          id="payg-schedule-checksum"
          name="checksum"
          required
          spellCheck={false}
        />
      </div>
      <Button disabled={pending} type="submit">
        {pending ? "Loading schedule…" : "Load PAYG schedule"}
      </Button>
      <p className="basis-full text-sm text-muted-foreground">
        Hirix HR withholds from this schedule on the pay run. A missing schedule stops the pay run.
        Nothing is sent to the ATO.
      </p>
      {state.error ? (
        <p className="basis-full text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="basis-full text-sm text-muted-foreground">{state.success}</p>
      ) : null}
    </form>
  );
}
