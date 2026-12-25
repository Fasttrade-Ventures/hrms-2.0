"use client";

import { useActionState } from "react";

import {
  deleteRecurringAllowanceAction,
  updateEmployeeCompensationAction,
  upsertRecurringAllowanceAction,
  type HrActionState,
} from "@/app/(hr)/hr/payroll/actions";
import {
  HrFormMessage,
  HrGhostButton,
  HrPrimaryButton,
} from "@/components/hr/employees/form-fields";
import { PortalSectionCard } from "@/components/portal/portal-section";
import { currencySymbolLabel, formatMoney, type DisplayCurrency } from "@/lib/money";
import type {
  AllowanceComponentOption,
  EmployeeCompensation,
  RecurringAllowance,
} from "@/lib/payroll/compensation";

const initialState: HrActionState = {};

export function EmployeeCompensationPanel({
  employeeId,
  compensation,
  allowances,
  allowanceComponents,
  country = "MY",
  currency = "MYR",
}: {
  country?: "MY" | "AU";
  currency?: DisplayCurrency;
  employeeId: string;
  compensation: EmployeeCompensation;
  allowances: RecurringAllowance[];
  allowanceComponents: AllowanceComponentOption[];
}) {
  const [compState, compAction, compPending] = useActionState(
    updateEmployeeCompensationAction,
    initialState,
  );
  const [allowState, allowAction, allowPending] = useActionState(
    upsertRecurringAllowanceAction,
    initialState,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteRecurringAllowanceAction,
    initialState,
  );

  const isMy = country === "MY";
  const unit = currencySymbolLabel(currency);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-5">
      <PortalSectionCard title="Compensation">
        <p className="mb-4 text-sm text-muted-foreground">
          {isMy
            ? "EPF employee and employer rates apply to this staff member on the next payrun."
            : "Salary and rates apply to this staff member on the next payrun."}
        </p>
        <form action={compAction} className="grid gap-4 md:grid-cols-2">
          <input name="employeeId" type="hidden" value={employeeId} />
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Pay basis</span>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={compensation.payBasis}
              name="payBasis"
            >
              <option value="monthly">Monthly</option>
              <option value="hourly">Hourly</option>
              <option value="daily">Daily</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Basic salary ({unit})</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={compensation.basicSalary}
              name="basicSalary"
              step="0.01"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Hourly rate ({unit})</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={compensation.hourlyRate ?? ""}
              name="hourlyRate"
              step="0.0001"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Daily rate ({unit})</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={compensation.dailyRate ?? ""}
              name="dailyRate"
              step="0.01"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Hourly OT rate override ({unit})</span>
            <p className="text-xs text-muted-foreground">
              {isMy
                ? "Optional. Leave blank to use the Employment Act rate: basic / 26 / normal daily hours * multiplier * hours."
                : "Optional. Leave blank to use the hourly rate above (or annual salary / 52 / 38 when it is blank) * multiplier * hours."}
            </p>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={compensation.otHourlyRate ?? ""}
              name="otHourlyRate"
              placeholder="e.g. 25.00"
              step="0.0001"
              type="number"
            />
          </label>
          {isMy ? (
            <>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Extra EPF on top of statutory (%)</span>
                <p className="text-xs text-muted-foreground">
                  Added to the employee EPF rate below. Employee total rate = statutory + extra.
                </p>
                <input
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3"
                  defaultValue={compensation.voluntaryEpfExtraRate}
                  name="voluntaryEpfExtraRate"
                  step="0.01"
                  type="number"
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">EPF employee rate: statutory (%)</span>
                <input
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3"
                  defaultValue={compensation.epfEmployeeRate}
                  max={100}
                  min={0}
                  name="epfEmployeeRate"
                  step="0.01"
                  type="number"
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">EPF employer rate (%)</span>
                <input
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3"
                  defaultValue={compensation.epfEmployerRate}
                  max={100}
                  min={0}
                  name="epfEmployerRate"
                  step="0.01"
                  type="number"
                />
              </label>
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input
                  className="size-4 rounded border border-input"
                  defaultChecked={compensation.eisEligible}
                  name="eisEligible"
                  type="checkbox"
                />
                <span className="text-muted-foreground">
                  EIS eligible (ages 18–59, citizens and PR only are applied automatically)
                </span>
              </label>
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input
                  className="size-4 rounded border border-input"
                  defaultChecked={compensation.domesticWorker ?? false}
                  name="domesticWorker"
                  type="checkbox"
                />
                <span className="text-muted-foreground">Domestic worker (excluded from EIS)</span>
              </label>
              <input name="myStatutoryFlags" type="hidden" value="1" />
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input
                  className="size-4 rounded border border-input"
                  defaultChecked={compensation.lindungOptedOut ?? false}
                  name="lindungOptedOut"
                  type="checkbox"
                />
                <span className="text-muted-foreground">
                  Opted out of LINDUNG 24 Jam (Malaysians only, via Portal Lindung Faedah)
                </span>
              </label>
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input
                  className="size-4 rounded border border-input"
                  defaultChecked={compensation.socsoFirstContributionAfter55 ?? false}
                  name="socsoFirstContributionAfter55"
                  type="checkbox"
                />
                <span className="text-muted-foreground">
                  First SOCSO-covered job started at age 55 or older (Second Category only)
                </span>
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">SOCSO category override</span>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3"
                  defaultValue={compensation.socsoCategoryOverride ?? ""}
                  name="socsoCategoryOverride"
                >
                  <option value="">Auto (by age)</option>
                  <option value="cat1">Category 1</option>
                  <option value="cat2">Category 2</option>
                </select>
              </label>
            </>
          ) : (
            <>
              <input
                name="voluntaryEpfExtraRate"
                type="hidden"
                value={compensation.voluntaryEpfExtraRate}
              />
              <input name="epfEmployeeRate" type="hidden" value={compensation.epfEmployeeRate} />
              <input name="epfEmployerRate" type="hidden" value={compensation.epfEmployerRate} />
              {compensation.eisEligible ? (
                <input name="eisEligible" type="hidden" value="on" />
              ) : null}
              <input
                name="socsoCategoryOverride"
                type="hidden"
                value={compensation.socsoCategoryOverride ?? ""}
              />
            </>
          )}
          <div className="md:col-span-2 space-y-2">
            <HrFormMessage error={compState.error} success={compState.success} />
            <HrPrimaryButton disabled={compPending} type="submit">
              {compPending ? "Saving…" : "Save compensation"}
            </HrPrimaryButton>
          </div>
        </form>
      </PortalSectionCard>

      <PortalSectionCard title="Recurring allowances">
        {allowances.length > 0 ? (
          <ul className="mb-4 space-y-2">
            {allowances.map((allowance) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
                key={allowance.id}
              >
                <div>
                  <p className="font-medium">
                    {allowance.componentName}{" "}
                    <span className="text-muted-foreground">({allowance.componentCode})</span>
                  </p>
                  <p className="text-muted-foreground">
                    {formatMoney(allowance.amount, currency)} · from {allowance.effectiveFrom}
                    {allowance.effectiveTo ? ` to ${allowance.effectiveTo}` : ""}
                  </p>
                </div>
                <form action={deleteAction}>
                  <input name="allowanceId" type="hidden" value={allowance.id} />
                  <input name="employeeId" type="hidden" value={employeeId} />
                  <HrGhostButton disabled={deletePending} type="submit">
                    Remove
                  </HrGhostButton>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-sm text-muted-foreground">No recurring allowances configured.</p>
        )}

        <form action={allowAction} className="grid gap-4 md:grid-cols-2">
          <input name="employeeId" type="hidden" value={employeeId} />
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Allowance type</span>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              name="componentId"
              required
            >
              <option value="">Select allowance</option>
              {allowanceComponents.map((component) => (
                <option key={component.id} value={component.id}>
                  {component.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Amount ({unit})</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              min="0"
              name="amount"
              required
              step="0.01"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Effective from</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={today}
              name="effectiveFrom"
              required
              type="date"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Effective to (optional)</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              name="effectiveTo"
              type="date"
            />
          </label>
          <div className="md:col-span-2 space-y-2">
            <HrFormMessage
              error={allowState.error ?? deleteState.error}
              success={allowState.success ?? deleteState.success}
            />
            <HrPrimaryButton
              disabled={allowPending || allowanceComponents.length === 0}
              type="submit"
            >
              {allowPending ? "Adding…" : "Add allowance"}
            </HrPrimaryButton>
          </div>
        </form>
      </PortalSectionCard>
    </div>
  );
}
