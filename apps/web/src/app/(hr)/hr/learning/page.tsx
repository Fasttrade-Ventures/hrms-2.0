import { AdminLearning } from "@/components/learning/admin";
import { loadLearning } from "@/lib/learning/load";

export default async function HrLearningPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; edit?: string }>;
}) {
  const [params, data] = await Promise.all([searchParams, loadLearning("hr")]);
  const tab =
    params.tab === "assignments"
      ? "assignments"
      : params.tab === "completion"
        ? "completion"
        : "courses";
  return <AdminLearning key={params.edit ?? tab} data={data} tab={tab} edit={params.edit} />;
}
