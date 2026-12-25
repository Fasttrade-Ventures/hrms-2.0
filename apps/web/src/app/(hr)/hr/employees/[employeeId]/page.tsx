import { notFound } from "next/navigation";

import { EmployeeChecklistPanel } from "@/components/hr/employees/employee-checklist-panel";
import { SpecialistAccessPanel } from "@/components/hr/employees/specialist-access-panel";
import { EmployeeDocumentsSection } from "@/components/hr/documents/employee-documents-section";
import { EmployeeAssetsPanel } from "@/components/hr/employees/employee-assets-panel";
import { EmployeePayrollSection } from "@/components/hr/payroll/employee-payroll-section";
import { DeleteEmployeeButton } from "@/components/hr/employees/delete-employee-button";
import { EmployeeProfileView } from "@/components/hr/employees/employee-profile-view";
import { HrLinkButton } from "@/components/hr/hr-ui.client";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { getEmployeeDetail, listActiveEmployeesForSelect } from "@/lib/employees/queries";
import { listDocumentFolders } from "@/lib/hr/document-folders";
import { listEmployeeDocumentsForProfile, listRequiredDocuments } from "@/lib/hr/documents";
import { listActiveAssignmentsForEmployee } from "@/lib/assets/queries";
import { loadLeaveUnits } from "@/lib/leave/units";
import { getEmployeePayrollSectionData } from "@/lib/payroll/employee-payroll-section-data";
import { createClient } from "@/lib/supabase/server";

export default async function ViewEmployeePage({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  await requireRole("hr_administrator");

  const { employeeId } = await params;
  const [employee, documents, employees, requiredTypes, folders, assetAssignments] = await Promise.all([
    getEmployeeDetail(employeeId),
    listEmployeeDocumentsForProfile(employeeId).catch(() => []),
    listActiveEmployeesForSelect().catch(() => []),
    listRequiredDocuments(true).catch(() => []),
    listDocumentFolders().catch(() => []),
    listActiveAssignmentsForEmployee(employeeId).catch(() => []),
  ]);

  if (!employee) {
    notFound();
  }

  const [payroll, units] = await Promise.all([
    getEmployeePayrollSectionData(employee),
    Promise.all([createClient(), requireOrganizationId()]).then(([client, organizationId]) =>
      loadLeaveUnits(client, organizationId),
    ),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PortalPageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            <HrLinkButton href="/hr/employees" variant="outline">
              Back to list
            </HrLinkButton>
            <HrLinkButton href={`/hr/employees/${employee.id}/dossier`} variant="outline">
              View dossier
            </HrLinkButton>
            <DeleteEmployeeButton employeeId={employee.id} employeeName={employee.fullName} />
            <HrLinkButton href={`/hr/employees/${employee.id}/edit`}>Edit employee</HrLinkButton>
          </div>
        }
        description={`${employee.employeeNumber} · ${employee.email}`}
        title={employee.fullName}
      />

      <EmployeeProfileView
        country={payroll.country}
        currency={payroll.currency}
        employee={employee}
        standardDayHours={units.standardDayHours}
      />

      <EmployeeChecklistPanel employeeId={employee.id} />
      <SpecialistAccessPanel employeeId={employee.id} />

      <EmployeePayrollSection
        allowanceComponents={payroll.allowanceComponents}
        allowances={payroll.allowances}
        compensation={payroll.compensation}
        country={payroll.country}
        currency={payroll.currency}
        employeeId={employee.id}
        service={{
          joinDate: employee.joinDate,
          lastWorkingDate: employee.lastWorkingDate,
          firstScheduleManualWorker: employee.profile.firstScheduleManualWorker,
          terminationKind: employee.terminationKind,
          noticeMode: employee.noticeMode,
          unusedLeaveDays: employee.unusedLeaveDays,
          terminationIncludeBenefit: employee.terminationIncludeBenefit,
        }}
        taxProfile={payroll.taxProfile}
      />

      <EmployeeAssetsPanel
        assignments={assetAssignments}
        employeeId={employee.id}
        employeeStatus={employee.status}
      />

      <EmployeeDocumentsSection
        documents={documents}
        employeeId={employee.id}
        employeeName={employee.fullName}
        employees={employees}
        folders={folders}
        requiredTypes={requiredTypes}
      />
    </div>
  );
}
