import Link from "next/link";
import { EmptyState, ListCard } from "@hrms/ui";

import { submitCustomForm } from "@/app/(employee)/employee/forms/actions";
import {
  EmployeeRequestForm,
  HrField,
  HrTextInput,
} from "@/components/employee/employee-request-form";
import { formatDateTime, RequestStatusPill } from "@/components/employee/employee-shared";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { listEmployeeForms, listMyFormSubmissions } from "@/lib/forms/custom-forms";
import { cn } from "@/lib/utils";

export default async function EmployeeFormsPage({
  searchParams,
}: {
  searchParams: Promise<{ form?: string }>;
}) {
  const { form: requestedId } = await searchParams;
  const [forms, submissions] = await Promise.all([listEmployeeForms(), listMyFormSubmissions()]);

  const selected = forms.find((form) => form.id === requestedId) ?? forms[0] ?? null;

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Fill in a form from HR. A complete submission is sent for approval."
        title="Forms"
      />

      {forms.length === 0 ? (
        <EmptyState
          description="When HR saves a form, it appears here."
          title="No forms yet"
          variant="flat"
        />
      ) : (
        <div className="space-y-4">
          {forms.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {forms.map((form) => {
                const active = form.id === selected?.id;
                return (
                  <Link
                    className={cn(
                      "border px-3 py-1.5 text-sm",
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-border text-foreground hover:bg-muted",
                    )}
                    aria-current={active ? "page" : undefined}
                    href={`/employee/forms?form=${form.id}`}
                    key={form.id}
                  >
                    {form.name}
                  </Link>
                );
              })}
            </div>
          ) : null}

          {selected ? (
            <EmployeeRequestForm
              action={submitCustomForm}
              description={selected.fields.some((field) => field.required) ? "Required fields are marked." : undefined}
              submitLabel="Submit for approval"
              title={selected.name}
            >
              <input name="formId" type="hidden" value={selected.id} />
              <div className="grid gap-5 md:grid-cols-2">
                {selected.fields.map((field) => (
                  <HrField
                    hint={field.required ? "Required" : undefined}
                    id={`answer-${field.key}`}
                    key={field.key}
                    label={field.label}
                  >
                    {field.fieldType === "boolean" ? (
                      <label className="flex h-10 items-center gap-2 text-sm text-foreground" htmlFor={`answer-${field.key}`}>
                        <input
                          className="size-4 accent-primary"
                          id={`answer-${field.key}`}
                          name={`answer.${field.key}`}
                          required={field.required}
                          type="checkbox"
                          value="true"
                        />
                        Yes
                      </label>
                    ) : (
                      <HrTextInput
                        id={`answer-${field.key}`}
                        name={`answer.${field.key}`}
                        required={field.required}
                        step={field.fieldType === "number" ? "any" : undefined}
                        type={field.fieldType === "number" ? "number" : field.fieldType === "date" ? "date" : "text"}
                      />
                    )}
                  </HrField>
                ))}
              </div>
            </EmployeeRequestForm>
          ) : null}
        </div>
      )}

      <ListCard
        columns={[
          { key: "form", label: "Form" },
          { key: "answers", label: "Answers" },
          { key: "status", label: "Status", className: "w-28" },
        ]}
        empty={
          <EmptyState
            description="A submitted form stays here while it is reviewed."
            title="No submissions yet"
            variant="flat"
          />
        }
        header={
          <p className="text-sm font-medium text-[var(--foreground-primary)]">
            My submissions ({submissions.length})
          </p>
        }
        rows={submissions.map((submission) => ({
          id: submission.id,
          cells: {
            form: (
              <div>
                <p className="font-medium text-[var(--foreground-primary)]">{submission.formName}</p>
                <p className="text-sm text-[var(--foreground-muted)]">{formatDateTime(submission.createdAt)}</p>
              </div>
            ),
            answers:
              Object.entries(submission.values)
                .map(([key, value]) => `${key}: ${value}`)
                .join(" · ") || "—",
            status: <RequestStatusPill status={submission.status} />,
          },
        }))}
      />
    </div>
  );
}
