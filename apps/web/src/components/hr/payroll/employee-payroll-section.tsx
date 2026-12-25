"use client";

import { useState } from "react";

import { EmployeeCompensationPanel } from "@/components/hr/employees/employee-compensation-panel";
import { EmployeeTaxProfilePanel } from "@/components/hr/employees/employee-tax-profile-panel";
import { TerminationBenefitPanel } from "@/components/hr/employees/termination-benefit-panel";
import { cn } from "@/lib/utils";
import type { DisplayCurrency } from "@/lib/money";
import type {
  AllowanceComponentOption,
  EmployeeCompensation,
  EmployeeTaxProfile,
  RecurringAllowance,
} from "@/lib/payroll/compensation";
import { PortalSectionCard } from "@/components/portal/portal-section";

type PayrollTab = "compensation" | "tax" | "termination";

export function EmployeePayrollSection({
  employeeId,
  compensation,
  allowances,
  allowanceComponents,
  taxProfile,
  service,
  country = "MY",
  currency = "MYR",
}: {
  service?: {
    joinDate: string | null;
    lastWorkingDate: string | null;
    firstScheduleManualWorker?: boolean;
    terminationKind?: string | null;
    noticeMode?: string | null;
    unusedLeaveDays?: number | null;
    terminationIncludeBenefit?: boolean;
  };
  country?: "MY" | "AU";
  currency?: DisplayCurrency;
  employeeId: string;
  compensation: EmployeeCompensation;
  allowances: RecurringAllowance[];
  allowanceComponents: AllowanceComponentOption[];
  taxProfile: EmployeeTaxProfile;
}) {
  const [tab, setTab] = useState<PayrollTab>("compensation");

  const isMy = country === "MY";
  const tabs: Array<{ id: PayrollTab; label: string }> = [
    { id: "compensation", label: "Compensation" },
    ...(isMy
      ? [
          { id: "tax" as const, label: "Tax (TP1/TP3)" },
          { id: "termination" as const, label: "Termination benefit" },
        ]
      : []),
  ];

  return (
    <PortalSectionCard
      description={
        isMy
          ? "Set salary, EPF rates, allowances, and tax (TP1/TP3) for payrun calculations."
          : "Set salary and allowances for payrun calculations."
      }
      title="Payroll configuration"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 border-b">
          {tabs.map((item) => (
            <button
              className={cn(
                "px-4 py-2 text-sm font-medium",
                tab === item.id
                  ? "border-b-2 border-primary text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
              key={item.id}
              onClick={() => setTab(item.id)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "compensation" || !isMy ? (
          <EmployeeCompensationPanel
            allowanceComponents={allowanceComponents}
            allowances={allowances}
            compensation={compensation}
            country={country}
            currency={currency}
            employeeId={employeeId}
          />
        ) : tab === "termination" ? (
          <TerminationBenefitPanel
            compensation={compensation}
            employeeId={employeeId}
            firstScheduleManualWorker={service?.firstScheduleManualWorker}
            includeBenefit={service?.terminationIncludeBenefit}
            joinDate={service?.joinDate ?? null}
            lastWorkingDate={service?.lastWorkingDate ?? null}
            noticeMode={service?.noticeMode}
            terminationKind={service?.terminationKind}
            unusedLeaveDays={service?.unusedLeaveDays}
          />
        ) : (
          <EmployeeTaxProfilePanel employeeId={employeeId} taxProfile={taxProfile} />
        )}
      </div>
    </PortalSectionCard>
  );
}
