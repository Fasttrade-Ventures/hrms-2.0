import { EmployeePolicies } from "@/components/employee/employee-policies";
import { listPoliciesForEmployee } from "@/lib/policies/service";

export default async function EmployeePoliciesPage() {
  const policies = await listPoliciesForEmployee();
  return <EmployeePolicies policies={policies} />;
}
