import { EmployeeBenefits } from "@/components/employee/employee-benefits";
import { listBenefitsForEmployee } from "@/lib/benefits/service";
import { requireModule } from "@/lib/entitlements";

export default async function EmployeeBenefitsPage() {
  await requireModule("benefits");
  const { plans, perks } = await listBenefitsForEmployee();

  return <EmployeeBenefits perks={perks} plans={plans} />;
}
