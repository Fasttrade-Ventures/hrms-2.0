import type { ReactNode } from "react";
import Link from "next/link";

import { EmptyState } from "@hrms/ui";

import { DeleteEmployeeButton } from "@/components/hr/employees/delete-employee-button";
import { EmployeeDirectoryFilters } from "@/components/hr/employees/employee-directory-filters";
import {
  HrLinkButton,
  HrPagination,
} from "@/components/hr/hr-ui.client";
import {
  HrStatCards,
  HrTableCard,
} from "@/components/hr/hr-ui";
import { PortalAvatar } from "@/components/portal/portal-primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  EmployeeBranchFilter,
  EmployeeDirectoryStats,
  EmployeeListItem,
} from "@/lib/employees/queries";

function DirectoryCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground md:hidden">{label}</p>
      {children}
    </div>
  );
}

const DIRECTORY_GRID =
  "md:grid md:grid-cols-[minmax(190px,1.4fr)_minmax(120px,1fr)_minmax(120px,1fr)_88px_124px_140px] md:items-center md:gap-3";

function statusVariant(status: EmployeeListItem["displayStatus"]) {
  switch (status) {
    case "active":
      return "active" as const;
    case "on_leave":
      return "warning" as const;
    case "inactive":
      return "inactive" as const;
    case "terminated":
      return "destructive" as const;
  }
}

function statusLabel(status: EmployeeListItem["displayStatus"]) {
  switch (status) {
    case "on_leave":
      return "On leave";
    case "active":
      return "Active";
    case "inactive":
      return "Inactive";
    case "terminated":
      return "Terminated";
  }
}

function roleVariant(role: EmployeeListItem["roleLabel"]) {
  switch (role) {
    case "Manager":
      return "secondary" as const;
    case "Admin":
    case "Owner":
      return "destructive" as const;
    default:
      return "default" as const;
  }
}

function formatJoined(value: string) {
  const [year, month, day] = value.split("T")[0]?.split("-") ?? [];
  if (year && month && day) {
    return `${day.padStart(2, "0")}/${month.padStart(2, "0")}/${year}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const dayStr = String(date.getDate()).padStart(2, "0");
  const monthStr = String(date.getMonth() + 1).padStart(2, "0");
  return `${dayStr}/${monthStr}/${date.getFullYear()}`;
}

function buildHref(
  basePath: string,
  params: {
  search?: string;
  status: string;
  branchId: string;
  page?: number;
}) {
  const query = new URLSearchParams();
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.status !== "active") query.set("status", params.status);
  if (params.branchId !== "all") query.set("branchId", params.branchId);
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const qs = query.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function EmployeeList({
  employees,
  search,
  status,
  branchId,
  total,
  page,
  pageSize,
  stats,
  branches,
  inactiveCount,
  basePath = "/hr/employees",
  readOnly = false,
}: {
  employees: EmployeeListItem[];
  search?: string;
  status: string;
  branchId: string;
  total: number;
  page: number;
  pageSize: number;
  stats: EmployeeDirectoryStats;
  branches: EmployeeBranchFilter[];
  inactiveCount: number;
  basePath?: string;
  readOnly?: boolean;
}) {
  const activeTotal = stats.active;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const pages = Array.from({ length: Math.min(pageCount, 5) }, (_, index) => {
    if (pageCount <= 5) return index + 1;
    const start = Math.min(Math.max(1, page - 2), pageCount - 4);
    return start + index;
  });

  return (
    <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Employees</h1>
          <p className="max-w-[560px] text-xs text-muted-foreground sm:text-sm">
            {readOnly
              ? "View employees assigned to this branch."
              : "Create employees, edit profiles & statutory details, and manage employment status."}
          </p>
        </div>
        {readOnly ? null : (
          <div className="flex flex-wrap gap-2">
            <HrLinkButton href="/hr/employees/import" variant="outline">Bulk import</HrLinkButton>
            <HrLinkButton href="/hr/employees/create">+ Add employee</HrLinkButton>
          </div>
        )}
      </div>

      <HrStatCards
        items={[
          { hint: "employees", label: "Active", value: stats.active },
          { hint: "today", label: "On leave", value: stats.onLeave },
          { hint: "pending", label: "Invites open", value: stats.invitesOpen },
        ]}
      />

      <EmployeeDirectoryFilters
        activeTotal={activeTotal}
        basePath={basePath}
        branchId={branchId}
        branches={branches}
        inactiveCount={inactiveCount}
        search={search}
        status={status}
      />

      <HrTableCard>
        <div
          className={`hidden border-b bg-muted/50 px-4 py-3 text-xs font-semibold text-muted-foreground ${DIRECTORY_GRID}`}
        >
          <span>Employee</span>
          <span>Job title</span>
          <span>Branch / Dept</span>
          <span>Joined</span>
          <span>Status / Login</span>
          <span className="text-right">Actions</span>
        </div>

        {employees.length === 0 ? (
          <div className="p-6">
            <EmptyState
              action={
                readOnly ? undefined : (
                  <HrLinkButton href="/hr/employees/create">Create employee</HrLinkButton>
                )
              }
              description={
                search
                  ? "Try a different search term or clear filters."
                  : "Create your first employee to start building the directory."
              }
              title={search ? "No employees match your search" : "No employees yet"}
            />
          </div>
        ) : (
          <div className="divide-y divide-border">
            {employees.map((employee) => {
              const assignment =
                [employee.branchName, employee.departmentName].filter(Boolean).join(" · ") ||
                "Unassigned";

              return (
                <div className={`flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-muted/35 ${DIRECTORY_GRID}`} key={employee.id}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PortalAvatar
                      email={employee.email}
                      name={employee.fullName}
                      photoUrl={employee.profilePhotoUrl}
                    />
                    <div className="min-w-0">
                      <Link
                        className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                        href={`/hr/employees/${employee.id}`}
                      >
                        {employee.fullName}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {employee.employeeNumber} · {employee.email}
                      </p>
                    </div>
                  </div>

                  <DirectoryCell label="Job title">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={roleVariant(employee.roleLabel)}>{employee.roleLabel}</Badge>
                      <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">
                        {employee.jobTitle || "—"}
                      </span>
                    </div>
                  </DirectoryCell>
                  <DirectoryCell label="Branch / Dept">
                    <p className="min-w-0 truncate text-[13px] font-medium text-muted-foreground">
                      {assignment}
                    </p>
                  </DirectoryCell>
                  <DirectoryCell label="Joined">
                    <p className="text-xs tabular-nums text-muted-foreground">{formatJoined(employee.joinDate)}</p>
                  </DirectoryCell>
                  <DirectoryCell label="Status / Login">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={statusVariant(employee.displayStatus)}>
                        {statusLabel(employee.displayStatus)}
                      </Badge>
                      {!employee.hasLogin ? (
                        <Badge variant="outline">Invite pending</Badge>
                      ) : null}
                    </div>
                  </DirectoryCell>
                  <div className="flex items-center justify-start gap-2 md:justify-end">
                    {readOnly ? (
                      <HrLinkButton href={`/hr/employees/${employee.id}`} size="sm" variant="outline">
                        View
                      </HrLinkButton>
                    ) : (
                      <>
                        <Button
                          aria-label={`View employee dossier for ${employee.fullName}`}
                          render={<Link href={`/hr/employees/${employee.id}/dossier`} />}
                          size="icon-sm"
                          title="Employee dossier PDF"
                          variant="outline"
                        >
                          <svg aria-hidden fill="none" height="16" viewBox="0 0 24 24" width="16">
                            <path
                              d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="1.75"
                            />
                            <path
                              d="M14 2v6h6M9.5 13h5M9.5 17h5M9.5 9H12"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="1.75"
                            />
                          </svg>
                        </Button>
                        <DeleteEmployeeButton
                          employeeId={employee.id}
                          employeeName={employee.fullName}
                          variant="icon"
                        />
                        <HrLinkButton href={`/hr/employees/${employee.id}/edit`} size="sm" variant="outline">
                          Edit
                        </HrLinkButton>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </HrTableCard>

      <HrPagination
        from={from}
        itemLabel="employees"
        nextHref={
          page < pageCount ? buildHref(basePath, { search, status, branchId, page: page + 1 }) : undefined
        }
        page={page}
        pageLinks={pages.map((pageNumber) => ({
          page: pageNumber,
          href: buildHref(basePath, { search, status, branchId, page: pageNumber }),
        }))}
        prevHref={page > 1 ? buildHref(basePath, { search, status, branchId, page: page - 1 }) : undefined}
        to={to}
        total={total}
      />
    </div>
  );
}
