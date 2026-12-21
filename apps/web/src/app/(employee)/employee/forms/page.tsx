import { EmployeeForms } from "@/components/employee/employee-forms";
import { listEmployeeForms, listMyFormSubmissions } from "@/lib/forms/custom-forms";
export default async function EmployeeFormsPage({
  searchParams,
}: {
  searchParams: Promise<{ form?: string }>;
}) {
  const [{ form }, forms, submissions] = await Promise.all([
    searchParams,
    listEmployeeForms(),
    listMyFormSubmissions(),
  ]);
  return <EmployeeForms requestedId={form} forms={forms} submissions={submissions} />;
}
