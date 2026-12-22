import { redirect } from "next/navigation";

import { todayInKualaLumpur } from "@/lib/benefits/plan-rules";
import { FamilySection } from "@/components/employee/family-section";
import { ProfilePage } from "@/components/employee/employee-profile";
import { listOwnFamily } from "@/lib/employees/family";
import { getCurrentEmployeeDetail } from "@/lib/employees/self";

export default async function EmployeeFamilyPage() {
  const employee = await getCurrentEmployeeDetail();

  if (!employee) {
    redirect("/auth/login?error=no_membership");
  }

  const family = await listOwnFamily();

  return (
    <ProfilePage active="family" employee={employee}>
      <FamilySection
        contacts={family.contacts}
        dependents={family.dependents}
        today={todayInKualaLumpur()}
      />
    </ProfilePage>
  );
}
