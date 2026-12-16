"use client";

import {
  HrCheckbox,
  HrField,
  HrSelect,
  HrTextarea,
  HrTextInput,
} from "@/components/hr/employees/form-fields";
import { currencySymbolLabel, type DisplayCurrency } from "@/lib/money";
import { careersVisibilityLabel, formatJobSalaryRange } from "@/lib/recruitment/public-salary";

export type OrgSelectOption = { id: string; name: string };

const EMPLOYMENT_TYPES = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "intern", label: "Intern" },
] as const;

export function RequisitionCareersSummary({
  published,
  status,
  salaryMin,
  salaryMax,
  currency,
}: {
  published: boolean;
  status: string;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: DisplayCurrency;
}) {
  const salary = formatJobSalaryRange(salaryMin, salaryMax, currency);
  return (
    <p className="text-sm text-muted-foreground">
      {careersVisibilityLabel(published, status)}
      {salary ? ` · ${salary}` : " · Salary not shown"}
    </p>
  );
}

export function RequisitionFormFields({
  branches,
  departments,
  defaults,
  idPrefix = "",
  currency = "MYR",
}: {
  branches: OrgSelectOption[];
  departments: OrgSelectOption[];
  defaults?: {
    title?: string;
    description?: string | null;
    headcount?: number;
    employmentType?: string | null;
    departmentId?: string | null;
    branchId?: string | null;
    published?: boolean;
    salaryMin?: number | null;
    salaryMax?: number | null;
  };
  idPrefix?: string;
  currency?: DisplayCurrency;
}) {
  const titleId = `${idPrefix}title`;
  const descriptionId = `${idPrefix}description`;
  const headcountId = `${idPrefix}headcount`;
  const employmentTypeId = `${idPrefix}employmentType`;
  const departmentId = `${idPrefix}departmentId`;
  const branchId = `${idPrefix}branchId`;
  const salaryMinId = `${idPrefix}salaryMin`;
  const salaryMaxId = `${idPrefix}salaryMax`;
  const publishedId = `${idPrefix}published`;
  const salaryLabel = currencySymbolLabel(currency);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <HrField id={titleId} label="Title">
          <HrTextInput
            defaultValue={defaults?.title ?? ""}
            id={titleId}
            name="title"
            required
          />
        </HrField>
      </div>
      <div className="md:col-span-2">
        <HrField id={descriptionId} label="Description">
          <HrTextarea
            defaultValue={defaults?.description ?? ""}
            id={descriptionId}
            name="description"
            rows={3}
          />
        </HrField>
      </div>
      <HrField id={headcountId} label="Headcount">
        <HrTextInput
          defaultValue={String(defaults?.headcount ?? 1)}
          id={headcountId}
          max={99}
          min={1}
          name="headcount"
          required
          type="number"
        />
      </HrField>
      <HrField id={employmentTypeId} label="Employment type">
        <HrSelect
          defaultValue={defaults?.employmentType ?? "full_time"}
          id={employmentTypeId}
          name="employmentType"
        >
          {EMPLOYMENT_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </HrSelect>
      </HrField>
      <HrField id={departmentId} label="Department">
        <HrSelect defaultValue={defaults?.departmentId ?? ""} id={departmentId} name="departmentId">
          <option value="">None</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </HrSelect>
      </HrField>
      <HrField id={branchId} label="Branch">
        <HrSelect defaultValue={defaults?.branchId ?? ""} id={branchId} name="branchId">
          <option value="">None</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </HrSelect>
      </HrField>
      <HrField
        hint="Optional. Shown on the public careers page in the company currency. Leave blank to hide the amount."
        id={salaryMinId}
        label={`Salary minimum (${salaryLabel})`}
      >
        <HrTextInput
          defaultValue={defaults?.salaryMin != null ? String(defaults.salaryMin) : ""}
          id={salaryMinId}
          min={0}
          name="salaryMin"
          step="0.01"
          type="number"
        />
      </HrField>
      <HrField
        hint="Must be at least the minimum when both amounts are set."
        id={salaryMaxId}
        label={`Salary maximum (${salaryLabel})`}
      >
        <HrTextInput
          defaultValue={defaults?.salaryMax != null ? String(defaults.salaryMax) : ""}
          id={salaryMaxId}
          min={0}
          name="salaryMax"
          step="0.01"
          type="number"
        />
      </HrField>
      <div className="md:col-span-2">
        <HrCheckbox
          defaultChecked={defaults?.published === true}
          id={publishedId}
          label="Publish on the careers page"
          name="published"
          value="true"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          Only open requisitions appear publicly. On hold and closed roles stay off the page until
          they are open again.
        </p>
      </div>
    </div>
  );
}
