import { ProfilePage } from "@/components/employee/employee-profile";
import Link from "next/link";
import { DetailCard, Fact } from "@/components/employee/detail";
import { KeyRound, ShieldCheck, ExternalLink } from "@/components/employee/workplace";
import { getCurrentEmployeeDetail } from "@/lib/employees/self";
import { redirect } from "next/navigation";

export default async function ProfileSecurityPage() {
  const employee = await getCurrentEmployeeDetail();

  if (!employee) {
    redirect("/auth/login?error=no_membership");
  }

  return (
    <ProfilePage employee={employee} active="security">
      <DetailCard title="Password" icon={<KeyRound />}>
        <p className="ed-copy">
          You’ll need your current password to confirm a change. Use a unique password for your work
          account.
        </p>
        <div className="tl-actions ed-buttons">
          <Link className="tl-primary" href="/auth/change-password">
            Change password <ExternalLink />
          </Link>
        </div>
      </DetailCard>
      <div className="tl-rail">
        <DetailCard title="Account" icon={<ShieldCheck />}>
          <Fact label="Signed in as">{employee.email}</Fact>
          <Fact label="Roles">{employee.membership?.roles.join(", ") || "Employee"}</Fact>
        </DetailCard>
        <DetailCard title="Keep your account safe">
          <p className="ed-copy">Never share a password or verification code with anyone.</p>
        </DetailCard>
      </div>
    </ProfilePage>
  );
}
