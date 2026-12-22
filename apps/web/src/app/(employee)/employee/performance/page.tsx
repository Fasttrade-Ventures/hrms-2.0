import { EmployeeCheckIns } from "@/components/check-ins/employee";
import { EmployeePerformance } from "@/components/employee/employee-performance";
import { listMyAppraisals } from "@/lib/employee/performance";
import { requireModule } from "@/lib/entitlements";
import { loadCheckIns } from "@/lib/performance/check-ins";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireModule("performance");
  const { tab } = await searchParams;
  if (tab === "check-ins") {
    const data = await loadCheckIns("employee");
    return <EmployeeCheckIns data={data} />;
  }

  const rows = await listMyAppraisals().catch(() => []);
  return <EmployeePerformance rows={rows} />;
}
