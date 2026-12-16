import { EmptyState } from "@hrms/ui";

import { FormBuilder } from "@/components/hr/forms/form-builder";
import { formatDate } from "@/components/employee/employee-shared";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { requireRole } from "@/lib/auth/session";
import { listHrForms } from "@/lib/forms/custom-forms";

const TYPE_LABELS: Record<string, string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  boolean: "Yes / no",
};

export default async function HrFormsPage() {
  await requireRole("hr_administrator", "organization_owner");
  const forms = await listHrForms();

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Build a form once. Employees submit it, and the answer goes through the Form approval workflow."
        title="Forms"
      />

      <FormBuilder />

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">Saved forms</h2>
        {forms.length === 0 ? (
          <EmptyState
            description="Save a form above. It shows up here and on the employee Forms page."
            title="No forms yet"
            variant="flat"
          />
        ) : (
          <div className="overflow-x-auto border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold" scope="col">
                    Name
                  </th>
                  <th className="px-4 py-3 font-semibold" scope="col">
                    Fields
                  </th>
                  <th className="w-32 px-4 py-3 font-semibold" scope="col">
                    Created
                  </th>
                </tr>
              </thead>
              <tbody>
                {forms.map((form) => (
                  <tr className="border-b border-border last:border-b-0" key={form.id}>
                    <td className="px-4 py-3 align-top font-medium text-foreground">{form.name}</td>
                    <td className="px-4 py-3 align-top text-muted-foreground">
                      {form.fields.length === 0
                        ? "No fields"
                        : form.fields
                            .map((field) => {
                              const type = TYPE_LABELS[field.fieldType] ?? field.fieldType;
                              return `${field.required ? `${field.label}*` : field.label} (${type})`;
                            })
                            .join(", ")}
                    </td>
                    <td className="px-4 py-3 align-top tabular-nums text-muted-foreground">
                      {formatDate(form.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t px-4 py-2 text-xs text-muted-foreground">Required fields are marked with *.</p>
          </div>
        )}
      </section>
    </div>
  );
}
