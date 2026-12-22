import { EmployeeDocumentsView } from "@/components/employee/employee-documents-view";
import { LettersToSign } from "@/components/letters/letters-to-sign";
import { getMyDocumentComplianceSummary, listMyDocuments } from "@/lib/employee/documents";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { requireModule } from "@/lib/entitlements";
import { listOpenLetterRequestsForEmployee } from "@/lib/letters/signature-requests";

interface PageProps {
  searchParams: Promise<{ type?: string }>;
}

export default async function Page({ searchParams }: PageProps) {
  await requireModule("documents");
  const { type } = await searchParams;
  const { employeeId, organizationId } = await requireEmployeeContext();
  const [documents, summary, lettersToSign] = await Promise.all([
    listMyDocuments(),
    getMyDocumentComplianceSummary(),
    listOpenLetterRequestsForEmployee(organizationId, employeeId),
  ]);

  return (
    <>
      <LettersToSign requests={lettersToSign} />
      <EmployeeDocumentsView key={type} defaultType={type} documents={documents} summary={summary} />
    </>
  );
}
