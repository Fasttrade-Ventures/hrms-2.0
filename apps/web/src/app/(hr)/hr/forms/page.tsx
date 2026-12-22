import { AdminForms } from "@/components/forms/admin";
import { loadHrForms } from "@/lib/forms/load";

export default async function HrFormsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; edit?: string; form?: string }>;
}) {
  const params = await searchParams;
  const data = await loadHrForms(params.form);
  return (
    <AdminForms
      data={data}
      tab={params.tab === "responses" ? "responses" : "forms"}
      edit={params.edit}
    />
  );
}
