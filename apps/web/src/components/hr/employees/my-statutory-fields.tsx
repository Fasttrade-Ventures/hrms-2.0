import { HrCheckbox, HrField, HrSelect, HrTextInput } from "@/components/hr/employees/form-fields";

export function MyStatutoryFields({
  values,
}: {
  values?: {
    citizenship: string | null;
    taxResident: boolean;
    isDisabled: boolean;
    passportNumber?: string | null;
    passportCountry?: string | null;
    lastWorkingDate?: string | null;
  };
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-4 md:grid-cols-3">
        <HrField id="citizenship" label="Citizenship status">
          <HrSelect defaultValue={values?.citizenship ?? ""} id="citizenship" name="citizenship">
            <option value="">-- Select (required for payroll) --</option>
            <option value="citizen">Malaysian citizen</option>
            <option value="pr">Permanent resident</option>
            <option value="foreign">Foreign worker</option>
          </HrSelect>
        </HrField>
        <HrField id="passportNumber" label="Passport no. (non-MyKad staff)">
          <HrTextInput
            defaultValue={values?.passportNumber ?? ""}
            id="passportNumber"
            name="passportNumber"
            placeholder="Used on CP39 and PERKESO files"
          />
        </HrField>
        <HrField id="passportCountry" label="Passport country code">
          <HrTextInput
            defaultValue={values?.passportCountry ?? ""}
            id="passportCountry"
            maxLength={2}
            name="passportCountry"
            placeholder="e.g. ID"
          />
        </HrField>
        {values ? (
          <HrField id="lastWorkingDate" label="Last working date">
            <HrTextInput
              defaultValue={values.lastWorkingDate ?? ""}
              id="lastWorkingDate"
              name="lastWorkingDate"
              type="date"
            />
          </HrField>
        ) : null}
      </div>
      <input name="taxResidentField" type="hidden" value="1" />
      <input name="isDisabledField" type="hidden" value="1" />
      <div className="flex flex-wrap gap-6">
        <HrCheckbox
          defaultChecked={values?.taxResident ?? true}
          id="taxResident"
          label="Malaysian tax resident (182+ days)"
          name="taxResident"
        />
        <HrCheckbox
          defaultChecked={values?.isDisabled ?? false}
          id="isDisabled"
          label="Registered disabled (OKU) – RM7,000 tax relief"
          name="isDisabled"
        />
      </div>
    </div>
  );
}

export function ChildReliefFields({
  index,
  values,
}: {
  index: number;
  values?: { isDisabled?: boolean; inHigherEducation?: boolean };
}) {
  return (
    <div className="flex flex-wrap gap-4 md:col-span-3">
      <HrCheckbox
        defaultChecked={values?.isDisabled ?? false}
        id={`childDisabled_${index}`}
        label="Disabled (OKU)"
        name={`childDisabled_${index}`}
      />
      <HrCheckbox
        defaultChecked={values?.inHigherEducation ?? false}
        id={`childHigherEducation_${index}`}
        label="18+ in diploma/degree study"
        name={`childHigherEducation_${index}`}
      />
    </div>
  );
}
