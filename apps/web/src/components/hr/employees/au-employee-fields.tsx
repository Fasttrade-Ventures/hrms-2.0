import { HrCheckbox, HrField, HrSelect, HrTextInput } from "@/components/hr/employees/form-fields";
import { MaskedTaxNumberField } from "@/components/hr/employees/masked-secret";

export type AwardPackOption = { id: string; name: string };

export type AuEmployeeFieldValues = {
  employmentBasis?: "full_time" | "part_time" | "casual" | null;
  hourlyRate?: number | null;
  awardPackId?: string | null;
  awardClassificationCode?: string | null;
  taxNumber?: string | null;
  bsb?: string | null;
  bankAccountNumber?: string | null;
  superFundName?: string | null;
  superUsi?: string | null;
  superMemberNumber?: string | null;
  taxFreeThreshold?: boolean;
  studyLoan?: boolean;
  paygScale?: string | null;
  ordinaryHoursPerWeek?: number | null;
  isShiftworker?: boolean;
  awardAllowanceCodes?: string | null;
};

export const PAYG_SCALE_OPTIONS = [
  { value: "standard", label: "Resident (scale 1 or 2 from the tax-free threshold)" },
  { value: "foreign_resident", label: "Foreign resident (scale 3)" },
  { value: "full_medicare_exemption", label: "Full Medicare levy exemption (scale 5)" },
  { value: "half_medicare_exemption", label: "Half Medicare levy exemption (scale 6)" },
  { value: "no_tfn_resident", label: "No TFN provided, resident (scale 4)" },
  { value: "no_tfn_foreign_resident", label: "No TFN provided, foreign resident (scale 4)" },
  { value: "working_holiday_maker", label: "Working holiday maker (Schedule 15)" },
  { value: "working_holiday_maker_no_tfn", label: "Working holiday maker, no TFN (Schedule 15)" },
] as const;

/**
 * Australian tax, bank and super fields for the employee form.
 * Field names match `auEmployeeSchema`. The TFN is stored in `tax_number`.
 */
export function AuEmployeeFields({
  values = {},
  awardPacks = [],
}: {
  values?: AuEmployeeFieldValues;
  awardPacks?: AwardPackOption[];
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <HrField id="employmentBasis" label="Employment basis">
          <HrSelect
            defaultValue={values.employmentBasis ?? ""}
            id="employmentBasis"
            name="employmentBasis"
            required
          >
            <option value="">-- Select --</option>
            <option value="full_time">Full-time</option>
            <option value="part_time">Part-time</option>
            <option value="casual">Casual</option>
          </HrSelect>
        </HrField>
        <HrField id="hourlyRate" label="Hourly rate (A$)">
          <HrTextInput
            defaultValue={values.hourlyRate ? String(values.hourlyRate) : ""}
            id="hourlyRate"
            inputMode="decimal"
            name="hourlyRate"
            placeholder="0.00"
            required
          />
        </HrField>
        <HrField id="awardPackId" label="Award pack">
          <HrSelect defaultValue={values.awardPackId ?? ""} id="awardPackId" name="awardPackId">
            <option value="">No award pack</option>
            {awardPacks.map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.name}
              </option>
            ))}
          </HrSelect>
        </HrField>
        <HrField
          hint="Code from the pack. Used only when a pack is selected."
          id="awardClassificationCode"
          label="Award classification"
        >
          <HrTextInput
            defaultValue={values.awardClassificationCode ?? ""}
            id="awardClassificationCode"
            maxLength={80}
            name="awardClassificationCode"
            placeholder="L1"
          />
        </HrField>
        <HrField
          hint="8 or 9 digits. Hidden until you choose Show."
          id="taxNumber"
          label="Tax File Number"
        >
          <MaskedTaxNumberField
            defaultValue={values.taxNumber ?? ""}
            id="taxNumber"
            name="taxNumber"
          />
        </HrField>
        <HrField hint="6 digits" id="bsb" label="BSB">
          <HrTextInput
            defaultValue={values.bsb ?? ""}
            id="bsb"
            inputMode="numeric"
            maxLength={6}
            name="bsb"
            required
          />
        </HrField>
        <HrField id="bankAccountNumber" label="Account number">
          <HrTextInput
            defaultValue={values.bankAccountNumber ?? ""}
            id="bankAccountNumber"
            maxLength={20}
            name="bankAccountNumber"
            required
          />
        </HrField>
        <HrField id="superFundName" label="Super fund">
          <HrTextInput
            defaultValue={values.superFundName ?? ""}
            id="superFundName"
            name="superFundName"
            required
          />
        </HrField>
        <HrField id="superUsi" label="Super fund USI">
          <HrTextInput
            defaultValue={values.superUsi ?? ""}
            id="superUsi"
            maxLength={20}
            name="superUsi"
            required
          />
        </HrField>
        <HrField id="superMemberNumber" label="Super member number">
          <HrTextInput
            defaultValue={values.superMemberNumber ?? ""}
            id="superMemberNumber"
            maxLength={30}
            name="superMemberNumber"
            required
          />
        </HrField>
        <HrField hint="Used for part-time NES leave. Leave blank for a 38-hour week." id="ordinaryHoursPerWeek" label="Ordinary hours per week">
          <HrTextInput
            defaultValue={values.ordinaryHoursPerWeek ? String(values.ordinaryHoursPerWeek) : ""}
            id="ordinaryHoursPerWeek"
            inputMode="decimal"
            name="ordinaryHoursPerWeek"
          />
        </HrField>
        <HrField hint="Comma-separated pack codes, for example first_aid,meal_ot" id="awardAllowanceCodes" label="Award allowances">
          <HrTextInput
            defaultValue={values.awardAllowanceCodes ?? ""}
            id="awardAllowanceCodes"
            name="awardAllowanceCodes"
          />
        </HrField>
        <HrField id="paygScale" label="PAYG withholding scale">
          <HrSelect defaultValue={values.paygScale ?? "standard"} id="paygScale" name="paygScale">
            {PAYG_SCALE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </HrSelect>
        </HrField>
      </div>
      <div className="flex flex-wrap gap-6">
        <HrCheckbox
          defaultChecked={values.taxFreeThreshold ?? false}
          id="taxFreeThreshold"
          label="Claims the tax-free threshold"
          name="taxFreeThreshold"
        />
        <HrCheckbox
          defaultChecked={values.studyLoan ?? false}
          id="studyLoan"
          label="Has a study or training loan"
          name="studyLoan"
        />
        <HrCheckbox
          defaultChecked={values.isShiftworker ?? false}
          id="isShiftworker"
          label="Shiftworker entitled to 5 weeks annual leave"
          name="isShiftworker"
        />
      </div>
      <p className="text-sm text-muted-foreground">
        The stored hourly rate is used when no award pack is selected.
      </p>
      <p className="text-sm text-muted-foreground">
        Hirix HR calculates PAYG and super on the pay run. Single Touch Payroll is a file you
        download here, or it is lodged by Xero or MYOB when that connection is on.
      </p>
    </div>
  );
}
