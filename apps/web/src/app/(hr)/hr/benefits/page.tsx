import { BenefitsEditor } from "@/components/hr/benefits/benefits-editor";
import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { listBenefitsForHr } from "@/lib/benefits/service";

export default async function HrBenefitsPage() {
  const benefits = await listBenefitsForHr();

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Publish discounts and offers for every employee. Hidden offers stay off the staff list."
        title="Benefits"
      />
      <BenefitsEditor benefits={benefits} />
    </div>
  );
}
