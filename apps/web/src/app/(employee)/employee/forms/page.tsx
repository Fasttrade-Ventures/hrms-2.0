import { EmployeeForms } from "@/components/forms/employee";
import { loadEmployeeForms } from "@/lib/forms/load";

export default async function EmployeeFormsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; form?: string }>;
}) {
  const [params, data] = await Promise.all([searchParams, loadEmployeeForms()]);
  return (
    <EmployeeForms
      data={data}
      tab={params.tab === "mine" ? "mine" : "available"}
      formId={params.form}
    />
  );
}
