import { EmployeeDocumentsView } from "@/components/employee/employee-documents-view";
import { getMyDocumentComplianceSummary, listMyDocuments } from "@/lib/employee/documents";
import { requireModule } from "@/lib/entitlements";

interface PageProps {
  searchParams: Promise<{ type?: string }>;
}

export default async function Page({ searchParams }: PageProps) {
  await requireModule("documents");
  const { type } = await searchParams;
  const [documents, summary] = await Promise.all([
    listMyDocuments(),
    getMyDocumentComplianceSummary(),
  ]);

  return <EmployeeDocumentsView key={type} defaultType={type} documents={documents} summary={summary} />;
}
