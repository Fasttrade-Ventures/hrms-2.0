import { AUSTRALIAN_STATE_VALUES } from "@hrms/validation";
import { ProfilePage } from "@/components/employee/employee-profile";
import { ContactDetailsForm } from "@/components/employee/contact-details-form";
import {
  MALAYSIAN_STATE_OPTIONS,
  withCurrentDemographicsOption,
} from "@/lib/employees/malaysia-demographics";
import { getCurrentEmployeeDetail } from "@/lib/employees/self";
import { getOrganizationDisplay } from "@/lib/organization-display";
import { redirect } from "next/navigation";

export default async function Page() {
  const employee = await getCurrentEmployeeDetail();

  if (!employee) {
    redirect("/auth/login?error=no_membership");
  }

  const { country } = await getOrganizationDisplay();
  const stateOptions = withCurrentDemographicsOption(
    country === "AU" ? AUSTRALIAN_STATE_VALUES : MALAYSIAN_STATE_OPTIONS,
    employee.profile.state,
  );

  return (
    <ProfilePage employee={employee} active="address">
      <ContactDetailsForm
        stateOptions={stateOptions}
        country={employee.profile.country}
        values={{
          phone: employee.profile.phone,
          addressLine1: employee.profile.addressLine1,
          addressLine2: employee.profile.addressLine2,
          city: employee.profile.city,
          state: employee.profile.state,
          postcode: employee.profile.postcode,
        }}
      />
    </ProfilePage>
  );
}
