import { EmployeeLearning } from "@/components/learning/employee";
import { loadLearning } from "@/lib/learning/load";

export default async function EmployeeLearningPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; course?: string; lesson?: string }>;
}) {
  const [params, data] = await Promise.all([searchParams, loadLearning("employee")]);
  return (
    <EmployeeLearning
      key={params.course ?? params.tab ?? "mine"}
      data={data}
      tab={params.tab === "catalogue" ? "catalogue" : "mine"}
      courseId={params.course}
      lessonId={params.lesson}
    />
  );
}
