"use client";

import { useActionState, useMemo } from "react";

import { isMalaysia } from "@hrms/domain";
import { AUSTRALIAN_STATE_VALUES } from "@hrms/validation";

import {
  createBranch,
  deleteBranch,
  updateBranch,
  type OrgActionState,
} from "@/app/(hr)/hr/organization/actions";
import {
  HrField,
  HrCheckbox,
  HrSelect,
  HrTextInput,
  OrgDeleteButton,
  OrgFormActions,
  OrgFormCard,
  OrgStatCards,
  OrgTableCell,
  OrgTableEditLink,
  OrgTableRow,
  OrgTableShell,
  OrgTableStatus,
} from "@/components/hr/organization/org-ui";
import { HrLinkButton } from "@/components/hr/hr-ui.client";
import { PortalListPage } from "@/components/portal/portal-list-page";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { MALAYSIAN_STATE_OPTIONS } from "@/lib/employees/malaysia-demographics";
import type { BranchRow } from "@/lib/hr/organization";

const initialState: OrgActionState = {};

function weekendLabel(mode: BranchRow["weekendMode"]) {
  switch (mode) {
    case "fri_sat":
      return "Fri–Sat";
    case "sun_only":
      return "Sun only";
    default:
      return "Sat–Sun";
  }
}

export function BranchesList({
  branches,
  country = "MY",
}: {
  branches: BranchRow[];
  country?: "MY" | "AU";
}) {
  const isMy = isMalaysia(country);
  const totalEmployees = branches.reduce((sum, row) => sum + row.employeeCount, 0);

  return (
    <PortalListPage
      actions={
        <div className="flex gap-2">
          <HrLinkButton href="/hr/organization" variant="outline">
            Back to hub
          </HrLinkButton>
          <HrLinkButton href="/hr/organization/branches/create">Add branch</HrLinkButton>
        </div>
      }
      description="Sites with weekend mode and payroll cutoff settings."
      stats={
        <OrgStatCards
          items={[
            { label: "Branches", value: branches.length, hint: "active sites" },
            { label: "Assigned staff", value: totalEmployees, hint: "with branch set" },
            {
              label: "Avg staff / branch",
              value: branches.length ? Math.round(totalEmployees / branches.length) : 0,
              hint: "approximate",
            },
          ]}
        />
      }
      title="Branches"
    >
      <OrgTableShell
        emptyDescription="Create your first branch to assign employees and holidays."
        emptyTitle="No branches yet"
        headers={
          isMy
            ? ["Name", "Weekend", "Cutoff day", "HRDF", "LINDUNG", "Staff", "Status", "Action"]
            : ["Name", "Weekend", "Cutoff day", "Staff", "Status", "Action"]
        }
        isEmpty={branches.length === 0}
      >
        {branches.map((branch) => (
          <OrgTableRow key={branch.id}>
            <OrgTableCell variant="name">
              <span>{branch.name}</span>
              {branch.state ? (
                <span className="mt-0.5 block text-xs font-normal text-[var(--foreground-muted)]">
                  {branch.state}
                </span>
              ) : null}
            </OrgTableCell>
            <OrgTableCell>{weekendLabel(branch.weekendMode)}</OrgTableCell>
            <OrgTableCell>{branch.payrollCutoffDay}</OrgTableCell>
            {isMy ? (
              <>
                <OrgTableCell>
                  {branch.hrdfEnabled ? `Yes (${(branch.hrdfRate * 100).toFixed(2)}%)` : "No"}
                </OrgTableCell>
                <OrgTableCell>{branch.lindungEnabled ? "Yes" : "No"}</OrgTableCell>
              </>
            ) : null}
            <OrgTableCell variant="muted">{branch.employeeCount}</OrgTableCell>
            <OrgTableStatus />
            <OrgTableEditLink href={`/hr/organization/branches/${branch.id}/edit`} />
          </OrgTableRow>
        ))}
      </OrgTableShell>
    </PortalListPage>
  );
}

export function BranchForm({
  branch,
  country = "MY",
}: {
  branch?: BranchRow;
  country?: "MY" | "AU";
}) {
  const isMy = isMalaysia(country);
  const stateOptions: readonly string[] = isMy ? MALAYSIAN_STATE_OPTIONS : AUSTRALIAN_STATE_VALUES;
  const boundUpdate = useMemo(
    () => (branch ? updateBranch.bind(null, branch.id) : createBranch),
    [branch],
  );
  const [state, formAction, pending] = useActionState(boundUpdate, initialState);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        actions={
          <HrLinkButton href="/hr/organization/branches" variant="outline">
            Back to list
          </HrLinkButton>
        }
        description="Weekend mode drives working-day calculations; cutoff day scopes payroll."
        title={branch ? "Edit branch" : "Create branch"}
      />

      <OrgFormCard
        backHref="/hr/organization/branches"
        description="Save to make this branch available on employee profiles."
        title={branch ? "Edit branch" : "Create branch"}
      >
        <form action={formAction} className="space-y-5">
          <HrField id="name" label="Branch name">
            <HrTextInput defaultValue={branch?.name ?? ""} id="name" name="name" required />
          </HrField>
          <HrField
            hint="Printed on payslips for employees of this branch. Falls back to the company address."
            id="address"
            label="Branch address"
          >
            <HrTextInput defaultValue={branch?.address ?? ""} id="address" name="address" />
          </HrField>
          <HrField
            hint={
              isMy
                ? "Used to import Malaysia public holidays for this branch."
                : "Australian state or territory for this branch."
            }
            id="state"
            label="State / territory"
          >
            <HrSelect defaultValue={branch?.state ?? ""} id="state" name="state">
              <option value="">Not set</option>
              {stateOptions.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </HrSelect>
          </HrField>
          <div className="grid gap-4 md:grid-cols-2">
            <HrField id="weekendMode" label="Weekend mode">
              <HrSelect
                defaultValue={branch?.weekendMode ?? "sat_sun"}
                id="weekendMode"
                name="weekendMode"
              >
                <option value="sat_sun">Saturday–Sunday</option>
                <option value="fri_sat">Friday–Saturday</option>
                <option value="sun_only">Sunday only</option>
              </HrSelect>
            </HrField>
            <HrField id="payrollCutoffDay" label="Payroll cutoff day">
              <HrTextInput
                defaultValue={String(branch?.payrollCutoffDay ?? 6)}
                id="payrollCutoffDay"
                max={28}
                min={1}
                name="payrollCutoffDay"
                required
                type="number"
              />
            </HrField>
          </div>

          {isMy ? (
            <>
              <div className="space-y-4 rounded-lg border border-[var(--border-primary)] bg-[var(--surface-muted)]/40 p-4">
                <div>
                  <p className="text-sm font-medium text-foreground">HRDF (HRD Corp levy)</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Enable only for branches registered with HRD Corp. Levy is calculated on payrun
                    generation.
                  </p>
                </div>
                <HrCheckbox
                  defaultChecked={branch?.hrdfEnabled ?? false}
                  id="hrdfEnabled"
                  label="This branch is HRDF-registered"
                  name="hrdfEnabled"
                />
                <div className="grid gap-4 md:grid-cols-2">
                  <HrField id="hrdfRegistrationNumber" label="HRDF registration number">
                    <HrTextInput
                      defaultValue={branch?.hrdfRegistrationNumber ?? ""}
                      id="hrdfRegistrationNumber"
                      name="hrdfRegistrationNumber"
                      placeholder="Optional"
                    />
                  </HrField>
                  <HrField
                    hint="Default is 1% (HRD Corp standard)."
                    id="hrdfRatePercent"
                    label="Levy rate (%)"
                  >
                    <HrTextInput
                      defaultValue={String((branch?.hrdfRate ?? 0.01) * 100)}
                      id="hrdfRatePercent"
                      max={100}
                      min={0}
                      name="hrdfRatePercent"
                      step="0.01"
                      type="number"
                    />
                  </HrField>
                </div>
              </div>
            </>
          ) : null}

          <div className="space-y-4 rounded-lg border border-[var(--border-primary)] bg-[var(--surface-muted)]/40 p-4">
            <div>
              <p className="text-sm font-medium text-foreground">GPS geofence (Professional)</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Require employees assigned to this branch to clock in within the configured radius.
              </p>
            </div>
            <HrCheckbox
              defaultChecked={branch?.geofenceEnabled ?? false}
              id="geofenceEnabled"
              label="Enable geofence validation for clock-in"
              name="geofenceEnabled"
            />
            <div className="grid gap-4 md:grid-cols-2">
              <HrField id="latitude" label="Latitude">
                <HrTextInput
                  defaultValue={branch?.latitude != null ? String(branch.latitude) : ""}
                  id="latitude"
                  name="latitude"
                  placeholder="3.1390"
                  step="any"
                  type="number"
                />
              </HrField>
              <HrField id="longitude" label="Longitude">
                <HrTextInput
                  defaultValue={branch?.longitude != null ? String(branch.longitude) : ""}
                  id="longitude"
                  name="longitude"
                  placeholder="101.6869"
                  step="any"
                  type="number"
                />
              </HrField>
              <HrField id="geofenceRadiusM" label="Radius (meters)">
                <HrTextInput
                  defaultValue={String(branch?.geofenceRadiusM ?? 100)}
                  id="geofenceRadiusM"
                  min={25}
                  name="geofenceRadiusM"
                  type="number"
                />
              </HrField>
              <HrField id="geofenceOutsideAction" label="Outside radius rule">
                <HrSelect
                  defaultValue={branch?.geofenceOutsideAction ?? "flag"}
                  id="geofenceOutsideAction"
                  name="geofenceOutsideAction"
                >
                  <option value="flag">Flag (Allow clock-in, but flag as out-of-range)</option>
                  <option value="block">Block (Block clock-in from outside range)</option>
                </HrSelect>
              </HrField>
            </div>
          </div>

          {isMy ? (
            <>
              <div className="space-y-4 rounded-lg border border-[var(--border-primary)] bg-[var(--surface-muted)]/40 p-4">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Statutory employer registration
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Used on EPF, SOCSO and LHDN (CP39) export files. Leave blank to use organisation defaults.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <HrField id="epfEmployerNumber" label="EPF employer number">
                    <HrTextInput
                      defaultValue={branch?.epfEmployerNumber ?? ""}
                      id="epfEmployerNumber"
                      name="epfEmployerNumber"
                      placeholder="Optional"
                    />
                  </HrField>
                  <HrField id="socsoEmployerCode" label="SOCSO employer code">
                    <HrTextInput
                      defaultValue={branch?.socsoEmployerCode ?? ""}
                      id="socsoEmployerCode"
                      name="socsoEmployerCode"
                      placeholder="Optional"
                    />
                  </HrField>
                  <HrField
                    hint="LHDN employer number (E), e.g. E 908915-10."
                    id="lhdnEmployerNumber"
                    label="LHDN employer number"
                  >
                    <HrTextInput
                      defaultValue={branch?.lhdnEmployerNumber ?? ""}
                      id="lhdnEmployerNumber"
                      name="lhdnEmployerNumber"
                      placeholder="Optional"
                    />
                  </HrField>
                  <HrField
                    hint="Third Schedule rounding for EPF wage base."
                    id="epfWageRounding"
                    label="EPF wage rounding"
                  >
                    <HrSelect
                      defaultValue={branch?.epfWageRounding ?? "none"}
                      id="epfWageRounding"
                      name="epfWageRounding"
                    >
                      <option value="none">None</option>
                      <option value="ceil_rm50">Ceil to nearest RM 50</option>
                    </HrSelect>
                  </HrField>
                  <HrField
                    hint="Optional employer LINDUNG rate. Leave blank for 0%."
                    id="lindungEmployerRatePercent"
                    label="LINDUNG employer rate (%)"
                  >
                    <HrTextInput
                      defaultValue={
                        branch?.lindungEmployerRate ? String(branch.lindungEmployerRate * 100) : ""
                      }
                      id="lindungEmployerRatePercent"
                      max={100}
                      min={0}
                      name="lindungEmployerRatePercent"
                      placeholder="Optional"
                      step="0.01"
                      type="number"
                    />
                  </HrField>
                </div>
              </div>

              <div className="space-y-4 rounded-lg border border-[var(--border-primary)] bg-[var(--surface-muted)]/40 p-4">
                <div>
                  <p className="text-sm font-medium text-foreground">LINDUNG 24 Jam (PERKESO)</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Optional employee-borne coverage. When enabled, 0.75% of SOCSO wage base is
                    deducted each payrun.
                  </p>
                </div>
                <HrCheckbox
                  defaultChecked={branch?.lindungEnabled ?? false}
                  id="lindungEnabled"
                  label="Enable LINDUNG deductions for this branch"
                  name="lindungEnabled"
                />
              </div>
            </>
          ) : null}

          <OrgFormActions
            cancelHref="/hr/organization/branches"
            error={state.error}
            extra={
              branch ? (
                <OrgDeleteButton
                  confirmDescription="This permanently removes the branch. Employees must be reassigned first."
                  confirmTitle={`Delete ${branch.name}?`}
                  label="Delete branch"
                  onDelete={() => deleteBranch(branch.id)}
                  redirectHref="/hr/organization/branches"
                />
              ) : null
            }
            pending={pending}
            submitLabel={branch ? "Save branch" : "Create branch"}
            success={state.success}
          />
        </form>
      </OrgFormCard>
    </div>
  );
}
