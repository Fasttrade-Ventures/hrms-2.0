"use client";

import { useActionState, useState } from "react";

import { saveCustomFormAction, type FormActionState } from "@/app/(hr)/hr/forms/actions";
import { HrField, HrSelect, HrTextInput } from "@/components/hr/employees/form-fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type FieldType = "text" | "number" | "date" | "boolean";

type DraftRow = {
  id: string;
  label: string;
  key: string;
  fieldType: FieldType;
  required: boolean;
};

const initialState: FormActionState = {};

function blankRow(id: string): DraftRow {
  return {
    id,
    label: "",
    key: "",
    fieldType: "text",
    required: false,
  };
}

export function FormBuilder() {
  const [state, formAction, pending] = useActionState(saveCustomFormAction, initialState);
  const [rows, setRows] = useState<DraftRow[]>([blankRow("field-1")]);

  const updateRow = (id: string, patch: Partial<DraftRow>) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>New form</CardTitle>
        <p className="text-sm text-muted-foreground">
          Employees fill this in from Forms. A valid submission opens a Form approval.
        </p>
      </CardHeader>
      <CardContent className="pt-6">
        <form action={formAction} className="space-y-5">
          <input
            name="fieldsJson"
            type="hidden"
            value={JSON.stringify(
              rows.map((row) => ({
                label: row.label,
                key: row.key,
                fieldType: row.fieldType,
                required: row.required,
              })),
            )}
          />

          <HrField id="form-name" label="Form name">
            <HrTextInput id="form-name" name="name" placeholder="Equipment request" required />
          </HrField>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-foreground">Fields</p>
              <Button
                onClick={() => setRows((current) => [...current, blankRow(crypto.randomUUID())])}
                size="sm"
                type="button"
                variant="outline"
              >
                Add field
              </Button>
            </div>

            {rows.map((row, index) => (
              <div className="grid gap-3 border-t pt-3 md:grid-cols-12" key={row.id}>
                <div className="md:col-span-4">
                  <HrField id={`field-label-${row.id}`} label={`Label ${index + 1}`}>
                    <HrTextInput
                      id={`field-label-${row.id}`}
                      onChange={(event) => updateRow(row.id, { label: event.target.value })}
                      value={row.label}
                    />
                  </HrField>
                </div>
                <div className="md:col-span-3">
                  <HrField hint="Leave blank to use the label." id={`field-key-${row.id}`} label="Key">
                    <HrTextInput
                      id={`field-key-${row.id}`}
                      onChange={(event) => updateRow(row.id, { key: event.target.value })}
                      placeholder="reason"
                      value={row.key}
                    />
                  </HrField>
                </div>
                <div className="md:col-span-3">
                  <HrField id={`field-type-${row.id}`} label="Type">
                    <HrSelect
                      id={`field-type-${row.id}`}
                      onChange={(event) => updateRow(row.id, { fieldType: event.target.value as FieldType })}
                      value={row.fieldType}
                    >
                      <option value="text">Text</option>
                      <option value="number">Number</option>
                      <option value="date">Date</option>
                      <option value="boolean">Yes / no</option>
                    </HrSelect>
                  </HrField>
                </div>
                <div className="flex items-end justify-between gap-3 pb-1 md:col-span-2">
                  <label className="flex items-center gap-2 text-sm text-foreground" htmlFor={`field-required-${row.id}`}>
                    <input
                      checked={row.required}
                      className="size-4 accent-primary"
                      id={`field-required-${row.id}`}
                      onChange={(event) => updateRow(row.id, { required: event.target.checked })}
                      type="checkbox"
                    />
                    Required
                  </label>
                  {rows.length > 1 ? (
                    <Button
                      onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          {state.error ? (
            <p className="text-sm text-destructive" role="alert">
              {state.error}
            </p>
          ) : null}

          <Button disabled={pending} type="submit">
            {pending ? "Saving…" : "Save form"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
