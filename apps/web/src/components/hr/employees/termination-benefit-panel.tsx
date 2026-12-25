"use client";

import { buildMyTerminationPay, eaTerminationBenefit, money } from "@hrms/domain";
import { useActionState, useMemo, useState } from "react";

import { saveTerminationSettlementAction, type HrActionState } from "@/app/(hr)/hr/payroll/actions";
import { HrField, HrFormMessage, HrPrimaryButton, HrSelect, HrTextInput } from "@/components/hr/employees/form-fields";
import type { EmployeeCompensation } from "@/lib/payroll/compensation";
import { formatMoney } from "@/lib/money";

const initialState: HrActionState = {};

export function TerminationBenefitPanel({
  employeeId,
  compensation,
  joinDate,
  lastWorkingDate,
  firstScheduleManualWorker = false,
  terminationKind = null,
  noticeMode = null,
  unusedLeaveDays = null,
  includeBenefit = true,
}: {
  employeeId: string;
  compensation: EmployeeCompensation;
  joinDate: string | null;
  lastWorkingDate: string | null;
  firstScheduleManualWorker?: boolean;
  terminationKind?: string | null;
  noticeMode?: string | null;
  unusedLeaveDays?: number | null;
  includeBenefit?: boolean;
}) {
  const [start, setStart] = useState(joinDate?.slice(0, 10) ?? "");
  const [end, setEnd] = useState(lastWorkingDate?.slice(0, 10) ?? new Date().toISOString().slice(0, 10));
  const [basic, setBasic] = useState(String(compensation.basicSalary || ""));
  const [kind, setKind] = useState(terminationKind ?? "employer_termination");
  const [notice, setNotice] = useState(noticeMode ?? "served");
  const [leaveDays, setLeaveDays] = useState(unusedLeaveDays == null ? "" : String(unusedLeaveDays));
  const [benefitOn, setBenefitOn] = useState(includeBenefit);
  const [state, action, pending] = useActionState(saveTerminationSettlementAction, initialState);

  const result = useMemo(() => {
    if (!start || !end || end < start) return null;
    return eaTerminationBenefit({
      joinDate: start,
      terminationDate: end,
      monthlyBasic: money(Number(basic) || 0),
      payBasis: compensation.payBasis,
      dailyRate: compensation.dailyRate ? money(compensation.dailyRate) : null,
      hourlyRate: compensation.hourlyRate ? money(compensation.hourlyRate) : null,
      firstScheduleManualWorker,
    });
  }, [start, end, basic, compensation, firstScheduleManualWorker]);

  const finalPay = useMemo(() => {
    if (!start || !end || end < start) return null;
    return buildMyTerminationPay({
      joinDate: start,
      lastWorkingDate: end,
      monthlyBasic: money(Number(basic) || 0),
      payBasis: compensation.payBasis,
      dailyRate: compensation.dailyRate ? money(compensation.dailyRate) : null,
      hourlyRate: compensation.hourlyRate ? money(compensation.hourlyRate) : null,
      unusedLeaveDays: Number(leaveDays) || 0,
      terminationKind: kind as never,
      noticeMode: notice as never,
      includeTerminationBenefit: benefitOn,
      firstScheduleManualWorker,
    });
  }, [start, end, basic, compensation, leaveDays, kind, notice, benefitOn, firstScheduleManualWorker]);

  return (
    <div className="space-y-4" data-testid="termination-benefit">
      <p className="text-sm text-muted-foreground">
        Final pay covers salary to the last working day (s.18A), unused annual leave, notice or pay in lieu,
        and termination or lay-off benefit (10/15/20 days per year) when the Employment Act applies: wages of
        RM4,000 or less, or a First Schedule manual worker. Resignation and misconduct do not attract the
        statutory benefit.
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
                : result.monthsOfService < 12
                  ? "Not payable: under 12 months of continuous service"
                  : "Not payable: wages above RM4,000 and not a First Schedule manual worker"}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">Enter a join date on or before the termination date.</p>
      )}

      <form action={action} className="space-y-4 rounded-lg border p-4">
        <input name="employeeId" type="hidden" value={employeeId} />
        <p className="text-sm font-medium">Final pay for the next payrun</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <HrField id="term-last" label="Last working date">
            <HrTextInput
              id="term-last"
              name="lastWorkingDate"
              onChange={(event) => setEnd(event.target.value)}
              type="date"
              value={end}
            />
          </HrField>
          <HrField id="term-kind" label="How employment ended">
            <HrSelect
              id="term-kind"
              name="terminationKind"
              onChange={(event) => setKind(event.target.value)}
              value={kind}
            >
              <option value="employer_termination">Employer termination</option>
              <option value="layoff">Lay-off / retrenchment</option>
              <option value="resignation">Resignation</option>
              <option value="retirement">Retirement</option>
              <option value="contract_end">Contract ended</option>
              <option value="misconduct">Dismissal for misconduct</option>
            </HrSelect>
          </HrField>
          <HrField id="term-notice" label="Notice">
            <HrSelect id="term-notice" name="noticeMode" onChange={(event) => setNotice(event.target.value)} value={notice}>
              <option value="served">Notice served (salary to last day)</option>
              <option value="in_lieu">Payment in lieu of notice</option>
              <option value="none">No notice pay</option>
            </HrSelect>
          </HrField>
          <HrField hint="Leave blank to use the remaining annual leave balance." id="term-leave" label="Unused annual leave (days)">
            <HrTextInput
              id="term-leave"
              min={0}
              name="unusedLeaveDays"
              onChange={(event) => setLeaveDays(event.target.value)}
              step="0.5"
              type="number"
              value={leaveDays}
            />
          </HrField>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            checked={benefitOn}
            name="includeBenefit"
            onChange={(event) => setBenefitOn(event.target.checked)}
            type="checkbox"
          />
          Include statutory termination / lay-off benefit when eligible
        </label>
        {finalPay ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Unused leave pay</dt>
              <dd>{formatMoney(finalPay.unusedLeavePay.toNumber(), "MYR")}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Notice pay in lieu</dt>
              <dd>{formatMoney(finalPay.noticePay.toNumber(), "MYR")}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Termination benefit on payroll</dt>
              <dd>{formatMoney(finalPay.terminationBenefit.toNumber(), "MYR")}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Taxable compensation after exemption</dt>
              <dd>{formatMoney(finalPay.compensationTaxable.toNumber(), "MYR")}</dd>
            </div>
          </dl>
        ) : null}
        <HrFormMessage error={state.error} success={state.success} />
        <HrPrimaryButton disabled={pending} type="submit">
          {pending ? "Saving…" : "Save termination details"}
        </HrPrimaryButton>
      </form>
    </div>
  );
}
