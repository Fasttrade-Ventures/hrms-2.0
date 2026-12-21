import { OvertimeView } from "@/components/employee/overtime-view";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import { listOvertimeRequests } from "@/lib/employee/requests";
import { requireModule } from "@/lib/entitlements";

export default async function Page() {
  await requireModule("ot");
  const requests = await listOvertimeRequests();
  return <OvertimeView today={orgLocalDateString()} requests={requests} />;
}
