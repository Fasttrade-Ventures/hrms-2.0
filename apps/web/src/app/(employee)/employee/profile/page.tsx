import { ProfilePage } from "@/components/employee/employee-profile";
import Link from "next/link";
import { DetailCard, Fact } from "@/components/employee/detail";
import { Building2, Briefcase } from "@/components/portal/product-icons";
import { workplaceDate, ArrowRight } from "@/components/employee/workplace";
import { PrivateId } from "@/components/employee/profile-review";
import { getCurrentEmployeeDetail } from "@/lib/employees/self";
import { redirect } from "next/navigation";

export default async function Page() {
  const employee = await getCurrentEmployeeDetail();

  if (!employee) {
    redirect("/auth/login?error=no_membership");
  }

  return (
    <ProfilePage employee={employee} active="personal">
      <DetailCard title="Personal details" icon={<Briefcase />}>
        <Fact label="Full name">{employee.fullName}</Fact>
        <Fact label="Work email">{employee.email}</Fact>
        <Fact label="Phone">{employee.profile.phone}</Fact>
        <Fact label="IC / ID number">
          <PrivateId value={employee.profile.icNumber} />
        </Fact>
        <div className="tl-actions ed-buttons">
          <Link className="tl-outline" href="/employee/profile/address">
            Update contact details <ArrowRight />
          </Link>
        </div>
      </DetailCard>
      <div className="tl-rail">
        <DetailCard title="Employment" icon={<Building2 />}>
          <Fact label="Employee no.">{employee.employeeNumber}</Fact>
          <Fact label="Join date">{workplaceDate(employee.joinDate)}</Fact>
          <Fact label="Branch">{employee.branchName}</Fact>
          <Fact label="Department">{employee.departmentName}</Fact>
          {employee.managerName && <Fact label="Reports to">{employee.managerName}</Fact>}
        </DetailCard>
        <DetailCard title="Family and emergency">
          <p className="ed-copy">Keep your emergency contacts and dependents up to date.</p>
          <div className="tl-actions ed-buttons">
            <Link className="tl-outline" href="/employee/profile/family">
              Manage family <ArrowRight />
            </Link>
          </div>
        </DetailCard>
        <DetailCard title="Need a correction?">
          <p className="ed-copy">
            Ask HR to fix your name or IC number. HR reviews every request.
          </p>
          <div className="tl-actions ed-buttons">
            <Link className="tl-outline" href="/employee/profile/corrections">
              Request a correction <ArrowRight />
            </Link>
          </div>
        </DetailCard>
      </div>
    </ProfilePage>
  );
}
