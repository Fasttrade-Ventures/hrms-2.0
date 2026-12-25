"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

type PayrollTab = "runs" | "compliance" | "settings";

export function PayrollHubTabs({
  country,
  payrunsSlot,
  auComplianceSlot,
}: {
  country: "MY" | "AU";
  payrunsSlot: ReactNode;
  auComplianceSlot?: ReactNode;
}) {
  const [tab, setTab] = useState<PayrollTab>("runs");
  const isAu = country === "AU";

  const tabs: Array<{ key: PayrollTab; label: string }> = [
    { key: "runs", label: "Pay runs" },
    { key: "compliance", label: isAu ? "STP, Awards & PAYG" : "Year-end & Statutory" },
    { key: "settings", label: "Pay groups & Components" },
  ];

  return (
    <div className="space-y-4">
      <div
        aria-label="Payroll sections"
        className="flex flex-wrap gap-1.5 border-b border-[var(--border-primary)] pb-3"
        role="tablist"
      >
        {tabs.map((item) => {
          const active = tab === item.key;
          return (
            <button
              aria-selected={active}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "bg-[var(--accent-primary)] text-white shadow-xs"
                  : "border border-[var(--border-primary)] bg-[var(--surface-card)] text-[var(--foreground-muted)] hover:text-[var(--foreground-primary)]"
              }`}
              key={item.key}
              onClick={() => setTab(item.key)}
              role="tab"
              type="button"
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "runs" ? payrunsSlot : null}

      {tab === "compliance" ? (
        isAu && auComplianceSlot ? (
          <div className="grid gap-4 lg:grid-cols-2">{auComplianceSlot}</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
              <h3 className="text-sm font-bold text-[var(--foreground-primary)]">
                Year-end EA forms &amp; CP8D
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--foreground-muted)]">
                Generate annual EA statements for employees and LHDN CP8D summary files for Malaysian tax filing.
              </p>
              <Link
                className="mt-4 inline-flex h-9 items-center rounded-xl bg-[var(--surface-accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-primary)] transition-colors hover:bg-[#d6e8dd]"
                href="/hr/payroll/year-end"
              >
                Open year-end exports →
              </Link>
            </div>
            <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
              <h3 className="text-sm font-bold text-[var(--foreground-primary)]">
                KWSP, PERKESO &amp; LHDN rules
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--foreground-muted)]">
                Review statutory rate packs for EPF, SOCSO, EIS, and PCB calculations applied during pay runs.
              </p>
              <Link
                className="mt-4 inline-flex h-9 items-center rounded-xl border border-[var(--border-primary)] bg-[var(--surface-card)] px-3.5 text-xs font-semibold text-[var(--foreground-primary)] transition-colors hover:bg-[var(--surface-muted)]"
                href="/hr/organization/statutory-rules"
              >
                Manage statutory rules →
              </Link>
            </div>
          </div>
        )
      ) : null}

      {tab === "settings" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
            <h3 className="text-sm font-bold text-[var(--foreground-primary)]">Pay groups</h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--foreground-muted)]">
              Configure pay frequencies, cut-off dates, and employee pay group assignments.
            </p>
            <Link
              className="mt-4 inline-flex h-9 items-center rounded-xl border border-[var(--border-primary)] bg-[var(--surface-card)] px-3.5 text-xs font-semibold text-[var(--foreground-primary)] transition-colors hover:bg-[var(--surface-muted)]"
              href="/hr/organization/pay-groups"
            >
              Manage pay groups →
            </Link>
          </div>
          <div className="rounded-2xl border border-[var(--border-primary)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
            <h3 className="text-sm font-bold text-[var(--foreground-primary)]">Payroll components</h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--foreground-muted)]">
              Set up recurring allowances, bonuses, deductions, and taxable/statutory treatment.
            </p>
            <Link
              className="mt-4 inline-flex h-9 items-center rounded-xl border border-[var(--border-primary)] bg-[var(--surface-card)] px-3.5 text-xs font-semibold text-[var(--foreground-primary)] transition-colors hover:bg-[var(--surface-muted)]"
              href="/hr/organization/payroll-components"
            >
              Manage components →
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
