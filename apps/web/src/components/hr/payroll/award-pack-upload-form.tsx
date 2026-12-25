"use client";

import { useActionState } from "react";

import { uploadAwardPackAction, type HrActionState } from "@/app/(hr)/hr/payroll/actions";
import { Button } from "@/components/ui/button";

const initialState: HrActionState = {};

/** Loads a company award pack. Shown only for Australian payroll. */
export function AwardPackUploadForm() {
  const [state, action, pending] = useActionState(uploadAwardPackAction, initialState);

  return (
    <form action={action} className="flex flex-wrap items-end gap-4 rounded-lg border p-4">
      <div className="space-y-1">
        <label className="text-sm font-medium" htmlFor="award-pack-file">
          Award pack JSON
        </label>
        <input
          accept="application/json,.json"
          className="block h-8 text-sm"
          id="award-pack-file"
          name="pack"
          required
          type="file"
        />
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium" htmlFor="award-pack-checksum">
          SHA-256 checksum
        </label>
        <input
          autoComplete="off"
          className="block h-8 w-72 rounded-lg border px-2 font-mono text-sm"
          id="award-pack-checksum"
          name="checksum"
          required
          spellCheck={false}
        />
      </div>
      <Button disabled={pending} type="submit">
        {pending ? "Loading pack…" : "Load award pack"}
      </Button>
      <p className="basis-full text-sm text-muted-foreground">
        The Clerks, General Retail and Hospitality award packs from 1 July 2026 are built in.
        The file is stored only when the checksum matches its bytes. Employees with no pack keep the
        stored hourly rate.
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
