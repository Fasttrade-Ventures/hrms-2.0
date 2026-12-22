import Link from "next/link";
import type { ReactNode } from "react";
import { Briefcase, Building2, DollarSign, FileText, HeartPulse } from "@/components/portal/product-icons";
import { ShieldCheck } from "./workplace";
import { DetailPage } from "./detail";

import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { getOrganizationDisplay } from "@/lib/organization-display";

/** The Payroll tab holds Malaysian tax declarations (zakat, PCB, extra EPF), so Australian staff do not see it. */
export async function ProfilePage({
  active,
  employee,
  children,
}: {
  active: "personal" | "address" | "payroll" | "family" | "corrections" | "security";
  employee: {
    fullName: string;
    employeeNumber: string;
    departmentName: string | null;
    status: string;
  };
  children: ReactNode;
}) {
  const { country } = await getOrganizationDisplay();
  const initials = employee.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const icons = {
    personal: Briefcase,
    address: Building2,
    payroll: DollarSign,
    family: HeartPulse,
    corrections: FileText,
    security: ShieldCheck,
  };
  const tabs = [
    { id: "personal" as const, label: "Personal", href: "/employee/profile" },
    { id: "address" as const, label: "Address", href: "/employee/profile/address" },
    ...(country === "AU"
      ? []
      : [{ id: "payroll" as const, label: "Payroll", href: "/employee/profile/payroll" }]),
    { id: "family" as const, label: "Family", href: "/employee/profile/family" },
    { id: "corrections" as const, label: "Corrections", href: "/employee/profile/corrections" },
    { id: "security" as const, label: "Security", href: "/employee/profile/security" },
  ];

  return (
    <DetailPage title="My profile" subtitle="Manage your personal and employment information.">
      <section className="tl-card tl-wide ed-profile">
        <div className="ed-person">
          <span className="ed-avatar" aria-hidden>
            {initials}
          </span>
          <div>
            <h2>{employee.fullName}</h2>
            <p>{[employee.employeeNumber, employee.departmentName].filter(Boolean).join(" · ")}</p>
          </div>
          <span
            className={`tl-status ml-auto capitalize ${employee.status === "active" ? "good" : "waiting"}`}
          >
            {employee.status}
          </span>
        </div>
        <nav aria-label="Profile" className="ed-tabs">
          {tabs.map((tab) => {
            const Icon = icons[tab.id];
            return (
              <Link
                aria-current={active === tab.id ? "page" : undefined}
                href={tab.href}
                key={tab.id}
              >
                <Icon />
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </section>
      {children}
    </DetailPage>
  );
}

export function EmployeeInfoCard({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="space-y-1">
      <p className="text-[13px] font-medium text-[var(--foreground-muted)]">{label}</p>
      <p className="text-sm text-[var(--foreground-primary)]">{value?.trim() || "—"}</p>
    </div>
  );
}

export function EmployeeProfileHeader({
  fullName,
  email,
  employeeNumber,
  departmentName,
  branchName,
}: {
  fullName: string;
  email: string;
  employeeNumber: string;
  departmentName: string | null;
  branchName: string | null;
}) {
  return (
    <PortalPageHeader
      description={[employeeNumber, email, departmentName, branchName].filter(Boolean).join(" · ")}
      title={fullName}
    />
  );
}
