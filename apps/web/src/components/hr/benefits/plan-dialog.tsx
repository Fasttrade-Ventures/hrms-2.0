"use client";

import { useActionState, useEffect, useState } from "react";

import {
  assignEnrollmentAction,
  endEnrollmentAction,
  savePlanAction,
  setBenefitPlanActiveAction,
  type BenefitActionState,
} from "@/app/(hr)/hr/benefits/actions";
import { TimeDialog } from "@/components/employee/time-leave";
import "@/components/portal/field-grid.css";
import "@/components/learning/learning.css";
import "@/components/forms/forms.css";
import {
  BENEFIT_PLAN_CATEGORIES,
  formatBenefitDate,
  formatRinggit,
} from "@/lib/benefits/plan-rules";
import type {
  BenefitEnrollmentRecord,
  BenefitPlanRecord,
  EmployeeOption,
} from "@/lib/benefits/service";

const initialState: BenefitActionState = {};

function amountField(value: number | null): string {
  return value === null ? "" : String(value);
}

export function PlanDialog({
  plan,
  enrollments,
  employees,
  today,
  onSaved,
  close,
}: {
  plan: BenefitPlanRecord | null;
  enrollments: BenefitEnrollmentRecord[];
  employees: EmployeeOption[];
  today: string;
  onSaved: (planId: string) => void;
  close: () => void;
}) {
  const [editing, setEditing] = useState(plan === null);
  const [saveState, saveAction, savePending] = useActionState(savePlanAction, initialState);
  const [assignState, assignAction, assignPending] = useActionState(
    assignEnrollmentAction,
    initialState,
  );
  const [endState, endAction, endPending] = useActionState(endEnrollmentAction, initialState);

  useEffect(() => {
    if (saveState.ok && saveState.planId) {
      setEditing(false);
      onSaved(saveState.planId);
    }
  }, [saveState, onSaved]);

  const openEmployeeIds = new Set(
    enrollments.filter((e) => e.endDate === null).map((e) => e.employeeId),
  );
  const assignable = employees.filter((employee) => !openEmployeeIds.has(employee.id));

  return (
    <TimeDialog
      busy={savePending || assignPending || endPending}
      close={close}
      title={plan ? plan.name : "New benefit plan"}
    >
      {editing || !plan ? (
        <form action={saveAction} className="lr-reader lr-form">
          {plan ? <input name="id" type="hidden" value={plan.id} /> : null}
          <div className="field-grid">
            <label className="field-label field-wide">
              Plan name
              <input defaultValue={plan?.name ?? ""} maxLength={120} name="name" required />
            </label>
            <label className="field-label">
              Category
              <select defaultValue={plan?.category ?? "Medical"} name="category">
                {BENEFIT_PLAN_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              Provider
              <input defaultValue={plan?.provider ?? ""} maxLength={120} name="provider" />
            </label>
            <label className="field-label">
              Policy number
              <input defaultValue={plan?.policyNumber ?? ""} maxLength={60} name="policyNumber" />
            </label>
            <label className="field-label">
              Annual limit (RM) <small>Leave blank if none</small>
              <input
                defaultValue={amountField(plan?.annualLimit ?? null)}
                inputMode="decimal"
                name="annualLimit"
                placeholder="100000"
              />
            </label>
            <label className="field-label">
              Employer contribution (RM / month)
              <input
                defaultValue={amountField(plan?.employerMonthly ?? null)}
                inputMode="decimal"
                name="employerMonthly"
                placeholder="280"
              />
            </label>
            <label className="field-label">
              Employee contribution (RM / month)
              <input
                defaultValue={amountField(plan?.employeeMonthly ?? null)}
                inputMode="decimal"
                name="employeeMonthly"
                placeholder="0"
              />
            </label>
            <label className="field-label field-wide">
              Coverage summary <small>Shown to the employee in plan details</small>
              <textarea
                defaultValue={plan?.coverageSummary ?? ""}
                maxLength={1000}
                name="coverageSummary"
                rows={3}
              />
            </label>
            <label className="field-check field-wide">
              <input
                defaultChecked={plan ? plan.active : true}
                name="active"
                type="checkbox"
                value="true"
              />
              Visible to staff
            </label>
          </div>
          {saveState.error ? <p className="field-error">{saveState.error}</p> : null}
          <div className="tl-actions">
            <button className="tl-primary" disabled={savePending} type="submit">
              {savePending ? "Saving…" : "Save plan"}
            </button>
            <button
              className="tl-outline"
              onClick={plan ? () => setEditing(false) : close}
              type="button"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="lr-reader">
          <div className="fm-answers">
            <div>
              <dt>Provider</dt>
              <dd>{plan.provider || "Not set"}</dd>
            </div>
            <div>
              <dt>Policy number</dt>
              <dd>{plan.policyNumber || "Not set"}</dd>
            </div>
            <div>
              <dt>Annual limit</dt>
              <dd>{formatRinggit(plan.annualLimit)}</dd>
            </div>
            <div>
              <dt>Employer contribution</dt>
              <dd>{formatRinggit(plan.employerMonthly)} / month</dd>
            </div>
            <div>
              <dt>Employee contribution</dt>
              <dd>{formatRinggit(plan.employeeMonthly)} / month</dd>
            </div>
            <div>
              <dt>Enrolled</dt>
              <dd>{plan.currentEnrolled}</dd>
            </div>
          </div>
          {plan.coverageSummary ? <p className="lr-note">{plan.coverageSummary}</p> : null}
          <div className="tl-actions">
            <button className="tl-outline" onClick={() => setEditing(true)} type="button">
              Edit details
            </button>
            <form action={setBenefitPlanActiveAction}>
              <input name="id" type="hidden" value={plan.id} />
              <input name="active" type="hidden" value={plan.active ? "false" : "true"} />
              <button className="tl-outline" type="submit">
                {plan.active ? "Hide from staff" : "Show to staff"}
              </button>
            </form>
          </div>

          <p className="lr-note">
            <b>Enrolled staff</b>
          </p>
          {enrollments.length === 0 ? (
            <p className="lr-note">No one is enrolled in this plan yet.</p>
          ) : null}
          {enrollments.map((enrollment) => (
            <div className="lr-row" key={enrollment.id}>
              <div className="lr-main">
                <b>
                  {enrollment.employeeName}
                  {enrollment.employeeNumber ? ` (${enrollment.employeeNumber})` : ""}
                </b>
                <small>
                  Member {enrollment.memberNumber || "not set"} · {enrollment.dependentsCount}{" "}
                  dependents · Since {formatBenefitDate(enrollment.effectiveDate)}
                  {enrollment.endDate ? ` · Ended ${formatBenefitDate(enrollment.endDate)}` : ""}
                </small>
              </div>
              {enrollment.endDate === null ? (
                <form action={endAction} className="field-inline">
                  <input name="id" type="hidden" value={enrollment.id} />
                  <input
                    aria-label="End date"
                    defaultValue={today}
                    min={enrollment.effectiveDate}
                    name="endDate"
                    required
                    type="date"
                  />
                  <button className="tl-outline" data-danger disabled={endPending} type="submit">
                    End
                  </button>
                </form>
              ) : (
                <span className="lr-chip">Ended</span>
              )}
            </div>
          ))}
          {endState.error ? <p className="field-error">{endState.error}</p> : null}

          <p className="lr-note">
            <b>Assign an employee</b>
          </p>
          {plan.active ? null : (
            <p className="lr-note">Show this plan to staff before assigning employees.</p>
          )}
          <form action={assignAction} className="lr-reader lr-form">
            <input name="planId" type="hidden" value={plan.id} />
            <div className="field-grid">
              <label className="field-label field-wide">
                Employee
                <select defaultValue="" name="employeeId" required>
                  <option disabled value="">
                    {assignable.length ? "Choose an employee" : "Everyone is already enrolled"}
                  </option>
                  {assignable.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.name} ({employee.employeeNumber})
                    </option>
                  ))}
                </select>
              </label>
              <label className="field-label">
                Member number <small>Optional</small>
                <input maxLength={60} name="memberNumber" />
              </label>
              <label className="field-label">
                Dependents covered
                <input
                  defaultValue="0"
                  inputMode="numeric"
                  max={20}
                  min={0}
                  name="dependents"
                  type="number"
                />
              </label>
              <label className="field-label">
                Start date
                <input defaultValue={today} name="effectiveDate" required type="date" />
              </label>
              <label className="field-label">
                Notes <small>Internal, staff cannot see this</small>
                <input maxLength={500} name="notes" />
              </label>
            </div>
            {assignState.error ? <p className="field-error">{assignState.error}</p> : null}
            <div className="tl-actions">
              <button
                className="tl-primary"
                disabled={assignPending || !plan.active || assignable.length === 0}
                type="submit"
              >
                {assignPending ? "Assigning…" : "Assign employee"}
              </button>
            </div>
          </form>
        </div>
      )}
    </TimeDialog>
  );
}
