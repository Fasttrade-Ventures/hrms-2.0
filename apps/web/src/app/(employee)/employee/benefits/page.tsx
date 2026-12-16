import { EmptyState } from "@hrms/ui";

import { PortalPageHeader } from "@/components/portal/portal-primitives";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listBenefitsForEmployee } from "@/lib/benefits/service";

export default async function EmployeeBenefitsPage() {
  const benefits = await listBenefitsForEmployee();

  return (
    <div className="space-y-6">
      <PortalPageHeader
        description="Discounts and offers your company has published."
        title="Benefits"
      />

      {benefits.length === 0 ? (
        <Card className="py-0">
          <CardContent className="px-5 py-8">
            <EmptyState
              description="When HR publishes an offer, it will show up here."
              title="No benefits yet"
              variant="flat"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {benefits.map((benefit) => (
            <Card className="py-0" key={benefit.id}>
              <CardHeader className="border-b px-5 py-4">
                <CardTitle>{benefit.title}</CardTitle>
                {benefit.discountText ? (
                  <p className="text-sm text-[var(--foreground-secondary)]">
                    {benefit.discountText}
                  </p>
                ) : null}
              </CardHeader>
              {benefit.description || benefit.url ? (
                <CardContent className="space-y-3 px-5 py-4">
                  {benefit.description ? (
                    <p className="text-sm leading-relaxed text-[var(--foreground-secondary)]">
                      {benefit.description}
                    </p>
                  ) : null}
                  {benefit.url ? (
                    <a
                      className="inline-flex text-sm font-medium text-[var(--accent-primary)] underline-offset-4 hover:underline"
                      href={benefit.url}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Open offer
                    </a>
                  ) : null}
                </CardContent>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
