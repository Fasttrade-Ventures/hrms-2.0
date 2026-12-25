"use client";

import { useActionState, useState } from "react";

import {
  generateEaPdfAction,
  generatePcb2Action,
  setEmployeePcbManualAmountAction,
  updateEmployeeTaxProfileAction,
  type HrActionState,
} from "@/app/(hr)/hr/payroll/actions";
import { HrFormMessage, HrPrimaryButton, HrTextInput } from "@/components/hr/employees/form-fields";
import { ExportDownloadMessage } from "@/components/hr/payroll/export-download-message";
import { PortalSectionCard } from "@/components/portal/portal-section";
import type { EmployeeTaxProfile } from "@/lib/payroll/compensation";
import { tp1ReliefCatalog } from "@hrms/domain";

const initialState: HrActionState = {};

export function EmployeeTaxProfilePanel({
  employeeId,
  taxProfile,
}: {
  employeeId: string;
  taxProfile: EmployeeTaxProfile;
}) {
  const [state, action, pending] = useActionState(updateEmployeeTaxProfileAction, initialState);
  const [eaState, eaAction, eaPending] = useActionState(generateEaPdfAction, initialState);
  const [pcb2State, pcb2Action, pcb2Pending] = useActionState(generatePcb2Action, initialState);
  const [pcbState, pcbAction, pcbPending] = useActionState(
    setEmployeePcbManualAmountAction,
    initialState,
  );
  const [pcbMode, setPcbMode] = useState<"auto" | "manual">(
    taxProfile.pcbManualAmount === null ? "auto" : "manual",
  );
  const year = new Date().getFullYear();

  return (
    <div className="space-y-5">
      <PortalSectionCard title="PCB">
        <form action={pcbAction} className="space-y-4">
          <input name="employeeId" type="hidden" value={employeeId} />
          <label className="block space-y-1 text-sm">
            <span className="text-muted-foreground">Calculation</span>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              name="pcbMode"
              onChange={(event) => setPcbMode(event.target.value === "manual" ? "manual" : "auto")}
              value={pcbMode}
            >
              <option value="auto">Auto (calculated each payrun)</option>
              <option value="manual">Use manual amount</option>
            </select>
          </label>
          {pcbMode === "manual" ? (
            <label className="block space-y-1 text-sm">
              <span className="text-muted-foreground">PCB amount (RM)</span>
              <HrTextInput
                defaultValue={taxProfile.pcbManualAmount ?? ""}
                min={0}
                name="pcbManualAmount"
                required
                step="0.01"
                type="number"
              />
            </label>
          ) : null}
          {pcbMode === "manual" ? (
            <label className="block space-y-1 text-sm">
              <span className="text-muted-foreground">Reason for override</span>
              <HrTextInput
                defaultValue={taxProfile.pcbManualReason ?? ""}
                name="pcbManualReason"
                required
              />
            </label>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Manual amount applies to this and future payruns until cleared. Payslips still show PCB.
          </p>
          <div className="space-y-2">
            <HrFormMessage error={pcbState.error} success={pcbState.success} />
            <HrPrimaryButton disabled={pcbPending} type="submit">
              {pcbPending ? "Saving…" : "Save PCB setting"}
            </HrPrimaryButton>
          </div>
        </form>
      </PortalSectionCard>

      <PortalSectionCard title="TP1 — Current year reliefs">
        <form action={action} className="grid gap-4 md:grid-cols-2">
          <input name="employeeId" type="hidden" value={employeeId} />
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Marital status</span>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={taxProfile.maritalStatus ?? ""}
              name="maritalStatus"
            >
              <option value="">Not set</option>
              <option value="single">Single</option>
              <option value="married">Married</option>
              <option value="divorced">Divorced</option>
              <option value="widowed">Widowed</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Spouse working</span>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={
                taxProfile.spouseWorking === null ? "" : taxProfile.spouseWorking ? "yes" : "no"
              }
              name="spouseWorking"
            >
              <option value="">Not set</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input
              className="size-4 rounded border border-input"
              defaultChecked={taxProfile.spouseDisabled}
              name="spouseDisabled"
              type="checkbox"
            />
            <span className="text-muted-foreground">Spouse is disabled (OKU) – extra RM6,000 relief</span>
          </label>
          <label className="space-y-1 text-sm md:col-span-2">
            <span className="text-muted-foreground">Qualifying children (from dependents)</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-muted/40 px-3"
              disabled
              readOnly
              value={taxProfile.childCount}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Zakat annual (RM) — PCB rebate</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={taxProfile.zakatAnnual}
              name="zakatAnnual"
              step="0.01"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Zakat monthly (RM) — salary deduction</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={taxProfile.zakatMonthly}
              name="zakatMonthly"
              step="0.01"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm md:col-span-2">
            <span className="text-muted-foreground">PCB special scheme</span>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={taxProfile.pcbSpecialScheme ?? ""}
              name="pcbSpecialScheme"
            >
              <option value="">Standard resident rates</option>
              <option value="rep">Returning Expert Programme (15%)</option>
              <option value="knowledge_worker">Knowledge worker in specified region (15%)</option>
              <option value="c_suite">Approved C-suite, non-citizen resident (15%)</option>
            </select>
          </label>
          {tp1ReliefCatalog(`${year}-12-31`).map((item) => (
            <label className="space-y-1 text-sm" key={item.key}>
              <span className="text-muted-foreground">
                {item.label}
                {item.cap != null ? ` (cap RM${item.cap.toLocaleString()})` : ""}
              </span>
              <input
                className="flex h-9 w-full rounded-md border border-input bg-background px-3"
                defaultValue={taxProfile.tp1Claims[item.key] ?? 0}
                name={`tp1_${item.key}`}
                step="0.01"
                type="number"
              />
            </label>
          ))}
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Legacy other reliefs (RM)</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={taxProfile.otherReliefs}
              name="otherReliefs"
              step="0.01"
              type="number"
            />
          </label>
          <div className="md:col-span-2 space-y-2">
            <HrFormMessage error={state.error} success={state.success} />
            <HrPrimaryButton disabled={pending} type="submit">
              {pending ? "Saving…" : "Save TP1 profile"}
            </HrPrimaryButton>
          </div>
        </form>
      </PortalSectionCard>

      <PortalSectionCard title={`TP3 — ${year} opening balances`}>
        <p className="mb-4 text-sm text-muted-foreground">
          Enter previous employer YTD totals for mid-year joiners. These reduce PCB until caught up.
        </p>
        <form action={action} className="grid gap-4 md:grid-cols-3">
          <input name="employeeId" type="hidden" value={employeeId} />
          <input name="saveYtd" type="hidden" value="1" />
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">YTD gross (RM)</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={taxProfile.ytdGross}
              name="ytdGross"
              step="0.01"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">YTD EPF employee (RM)</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={taxProfile.ytdEpf}
              name="ytdEpf"
              step="0.01"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">YTD PCB (RM)</span>
            <input
              className="flex h-9 w-full rounded-md border border-input bg-background px-3"
              defaultValue={taxProfile.ytdPcb}
              name="ytdPcb"
              step="0.01"
              type="number"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">YTD SOCSO employee (RM)</span>
            <input className="flex h-9 w-full rounded-md border border-input bg-background px-3" defaultValue={taxProfile.ytdSocso} name="ytdSocso" step="0.01" type="number" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">YTD EIS employee (RM)</span>
            <input className="flex h-9 w-full rounded-md border border-input bg-background px-3" defaultValue={taxProfile.ytdEis} name="ytdEis" step="0.01" type="number" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">YTD zakat (RM)</span>
            <input className="flex h-9 w-full rounded-md border border-input bg-background px-3" defaultValue={taxProfile.ytdZakat} name="ytdZakat" step="0.01" type="number" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Benefits in kind (RM)</span>
            <input className="flex h-9 w-full rounded-md border border-input bg-background px-3" defaultValue={taxProfile.bikAmount} name="bikAmount" step="0.01" type="number" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Living accommodation (RM)</span>
            <input className="flex h-9 w-full rounded-md border border-input bg-background px-3" defaultValue={taxProfile.livingAccommodation} name="livingAccommodation" step="0.01" type="number" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">ESOS benefit (RM)</span>
            <input className="flex h-9 w-full rounded-md border border-input bg-background px-3" defaultValue={taxProfile.esosBenefit} name="esosBenefit" step="0.01" type="number" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Tax borne by employer (RM)</span>
            <input className="flex h-9 w-full rounded-md border border-input bg-background px-3" defaultValue={taxProfile.taxBorneByEmployer} name="taxBorneByEmployer" step="0.01" type="number" />
          </label>
          {tp1ReliefCatalog(`${year}-12-31`).map((item) => (
            <label className="space-y-1 text-sm" key={`tp3-${item.key}`}>
              <span className="text-muted-foreground">TP3 {item.label}</span>
              <input
                className="flex h-9 w-full rounded-md border border-input bg-background px-3"
                defaultValue={taxProfile.tp3Claims[item.key] ?? 0}
                name={`tp3_${item.key}`}
                step="0.01"
                type="number"
              />
            </label>
          ))}
          <div className="md:col-span-3 rounded-lg border bg-muted/30 p-3 text-sm">
            {taxProfile.openingBalance ? (
              <p className="text-muted-foreground">Opening balance recorded for {year}.</p>
            ) : (
              <p className="text-muted-foreground">No opening balance on file yet.</p>
            )}
          </div>
          <div className="md:col-span-3 space-y-2">
            <HrFormMessage error={state.error} success={state.success} />
            <HrPrimaryButton disabled={pending} type="submit">
              {pending ? "Saving…" : "Save TP3 opening balances"}
            </HrPrimaryButton>
          </div>
        </form>
      </PortalSectionCard>

      <PortalSectionCard title="EA PDF — year-end statement">
        <p className="mb-4 text-sm text-muted-foreground">
          Generate Form EA from YTD balances for this employee. Lock payruns during the year to populate totals.
        </p>
        <form action={eaAction} className="flex flex-wrap items-end gap-4">
          <input name="employeeId" type="hidden" value={employeeId} />
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Calendar year</span>
            <HrTextInput defaultValue={year} name="calendarYear" required type="number" />
          </label>
          <div className="space-y-2">
            <ExportDownloadMessage state={eaState} />
            <HrPrimaryButton disabled={eaPending} type="submit">
              {eaPending ? "Generating…" : "Generate EA PDF"}
            </HrPrimaryButton>
          </div>
        </form>
      </PortalSectionCard>

      <PortalSectionCard title="PCB II — statement of tax deduction">
        <p className="mb-4 text-sm text-muted-foreground">
          LHDN PCB 2(II) lists monthly MTD deducted from locked payruns.
        </p>
        <form action={pcb2Action} className="flex flex-wrap items-end gap-4">
          <input name="employeeId" type="hidden" value={employeeId} />
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Calendar year</span>
            <HrTextInput defaultValue={year} name="calendarYear" required type="number" />
          </label>
          <div className="space-y-2">
            <ExportDownloadMessage state={pcb2State} />
            <HrPrimaryButton disabled={pcb2Pending} type="submit">
              {pcb2Pending ? "Generating…" : "Generate PCB II"}
            </HrPrimaryButton>
          </div>
        </form>
      </PortalSectionCard>
    </div>
  );
}
