"use client";
import { updateEmployeePayrollDeclarationsAction } from "@/app/(employee)/employee/actions";
import type { EmployeePayrollDeclarations } from "@/lib/employee/payroll-declarations";
import { DetailCard, DetailMetric } from "./detail";
import { ProfileReview } from "./profile-review";
import { DollarSign } from "@/components/portal/product-icons";
function formatRate(rate: number): string {
  return Number.isInteger(rate) ? String(rate) : rate.toFixed(2).replace(/\.?0+$/, "");
}

export function EmployeePayrollDeclarationsForm({
  declarations: d,
}: {
  declarations: EmployeePayrollDeclarations;
}) {
  return (
    <ProfileReview
      title="Tax & zakat"
      save={updateEmployeePayrollDeclarationsAction}
      fields={[
        {
          name: "zakatAnnual",
          label: "Annual zakat (RM)",
          initial: String(d.zakatAnnual),
          max: 1000000,
        },
        {
          name: "zakatMonthly",
          label: "Monthly zakat from salary (RM)",
          initial: String(d.zakatMonthly),
          max: 100000,
        },
        {
          name: "otherReliefs",
          label: "Other annual tax reliefs (RM)",
          initial: String(d.otherReliefs),
          max: 1000000,
          wide: true,
        },
        {
          name: "voluntaryEpfExtraRate",
          label: "Extra EPF contribution (0–0.2%)",
          initial: String(d.voluntaryEpfExtraRate),
          max: 0.2,
          wide: true,
        },
      ]}
      preview={(draft) => (
        <>
          <DetailMetric
            label="Employee EPF"
            icon={<DollarSign />}
            value={formatRate(d.epfEmployeeRate + Number(draft.voluntaryEpfExtraRate)) + "%"}
          >
            <p className="ed-copy">
              {formatRate(d.epfEmployeeRate)}% statutory rate plus your optional extra contribution.
              Enter 0 to opt out of the extra contribution.
            </p>
          </DetailMetric>
          <DetailCard title="Declaration guide">
            <p className="ed-copy">
              Annual zakat and eligible reliefs from your LHDN TP1 form reduce monthly tax (PCB).
              Monthly zakat is a separate deduction from your salary after tax.
            </p>
            <p className="ed-copy mt-4">
              Contact HR to change your salary, marital status or statutory EPF rate.
            </p>
          </DetailCard>
        </>
      )}
    />
  );
}
