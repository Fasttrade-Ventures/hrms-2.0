import { ProfileRequestsQueue } from "@/components/hr/profile-requests/profile-requests-queue";
import { listCorrectionsForHr } from "@/lib/employees/profile-changes";

export default async function HrProfileRequestsPage() {
  const { pending, decided } = await listCorrectionsForHr();

  return <ProfileRequestsQueue decided={decided} pending={pending} />;
}
