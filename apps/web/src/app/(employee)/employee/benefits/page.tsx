import { EmployeeBenefits } from "@/components/employee/employee-benefits";
import { listBenefitsForEmployee } from "@/lib/benefits/service";

export default async function EmployeeBenefitsPage() {
  const benefits = await listBenefitsForEmployee();
  return <EmployeeBenefits benefits={benefits} />;
}
