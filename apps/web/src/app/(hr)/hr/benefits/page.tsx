import { BenefitsAdmin } from "@/components/hr/benefits/benefits-admin";
import { listBenefitsForHr } from "@/lib/benefits/service";

export default async function HrBenefitsPage() {
  const data = await listBenefitsForHr();

  return <BenefitsAdmin data={data} />;
}
