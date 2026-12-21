import { EmployeeLearning } from "@/components/employee/employee-learning";
import { listLearningForEmployee } from "@/lib/learning/service";
export default async function EmployeeLearningPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, courses] = await Promise.all([searchParams, listLearningForEmployee()]);
  return (
    <EmployeeLearning
      key={JSON.stringify([error, courses.map((c) => c.lessons.filter((l) => l.completed).length)])}
      courses={courses}
      error={error}
    />
  );
}
