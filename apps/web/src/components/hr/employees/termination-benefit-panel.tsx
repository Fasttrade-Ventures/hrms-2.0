"use client";

import { eaTerminationBenefit, money } from "@hrms/domain";
import { useMemo, useState } from "react";

import { HrField, HrTextInput } from "@/components/hr/employees/form-fields";
import type { EmployeeCompensation } from "@/lib/payroll/compensation";
import { formatMoney } from "@/lib/money";

export function TerminationBenefitPanel({
  compensation,
  joinDate,
  lastWorkingDate,
}: {
  compensation: EmployeeCompensation;
  joinDate: string | null;
  lastWorkingDate: string | null;
}) {
  const [start, setStart] = useState(joinDate?.slice(0, 10) ?? "");
  const [end, setEnd] = useState(lastWorkingDate?.slice(0, 10) ?? new Date().toISOString().slice(0, 10));
  const [basic, setBasic] = useState(String(compensation.basicSalary || ""));

  const result = useMemo(() => {
    if (!start || !end || end < start) return null;
    return eaTerminationBenefit({
      joinDate: start,
      terminationDate: end,
      monthlyBasic: money(Number(basic) || 0),
      payBasis: compensation.payBasis,
      dailyRate: compensation.dailyRate ? money(compensation.dailyRate) : null,
      hourlyRate: compensation.hourlyRate ? money(compensation.hourlyRate) : null,
    });
  }, [start, end, basic, compensation]);

  return (
    <div className="space-y-4" data-testid="termination-benefit">
      <p className="text-sm text-muted-foreground">
        Minimum benefit under the Employment (Termination and Lay-Off Benefits) Regulations 1980 when the
        employer ends the contract (not resignation or dismissal for misconduct). Applies to employees
        covered by the Employment Act; contracts may grant more.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <HrField id="tb-join" label="Join date">
          <HrTextInput id="tb-join" onChange={(event) => setStart(event.target.value)} type="date" value={start} />
        </HrField>
        <HrField id="tb-end" label="Termination date">
          <HrTextInput id="tb-end" onChange={(event) => setEnd(event.target.value)} type="date" value={end} />
        </HrField>
        <HrField
          hint={compensation.payBasis === "monthly" ? "Ordinary rate of pay = basic / 26" : undefined}
          id="tb-basic"
          label="Monthly basic (RM)"
        >
          <HrTextInput
            disabled={compensation.payBasis !== "monthly"}
            id="tb-basic"
            min={0}
            onChange={(event) => setBasic(event.target.value)}
            step="0.01"
            type="number"
            value={basic}
          />
        </HrField>
      </div>

      {result ? (
        <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Service</dt>
            <dd>
              {Math.floor(result.monthsOfService / 12)} years {result.monthsOfService % 12} months
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Ordinary rate of pay</dt>
            <dd>{formatMoney(result.ordinaryRateOfPay.toNumber(), "MYR")} a day</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Days per year of service</dt>
            <dd>{result.daysPerYear}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Minimum notice (s.12)</dt>
            <dd>{result.noticeWeeks} weeks</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">Termination benefit</dt>
            <dd className="text-lg font-semibold tabular-nums" data-testid="termination-benefit-amount">
              {result.eligible
                ? formatMoney(result.amount.toNumber(), "MYR")
                : "Not payable: under 12 months of continuous service"}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">Enter a join date on or before the termination date.</p>
      )}
    </div>
  );
}
