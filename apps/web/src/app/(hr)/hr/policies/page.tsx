import { PoliciesRegister } from "@/components/hr/policies/policies-register";
import { requireRole } from "@/lib/auth/session";
import { getOrganizationDisplay } from "@/lib/organization-display";
import { listPoliciesForHr } from "@/lib/policies/service";

export default async function PoliciesPage() {
  await requireRole("hr_administrator");
  const [policies, { country }] = await Promise.all([listPoliciesForHr(), getOrganizationDisplay()]);

  return <PoliciesRegister country={country} policies={policies} />;
}
