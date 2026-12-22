import { redirect } from "next/navigation";

import { CorrectionsSection } from "@/components/employee/corrections-section";
import { ProfilePage } from "@/components/employee/employee-profile";
import { listOwnCorrections, ownCurrentValues } from "@/lib/employees/profile-changes";
import { getCurrentEmployeeDetail } from "@/lib/employees/self";

export default async function EmployeeCorrectionsPage() {
  const employee = await getCurrentEmployeeDetail();

  if (!employee) {
    redirect("/auth/login?error=no_membership");
  }

  const [requests, current] = await Promise.all([listOwnCorrections(), ownCurrentValues()]);

  return (
    <ProfilePage active="corrections" employee={employee}>
      <CorrectionsSection current={current} requests={requests} />
    </ProfilePage>
  );
}
