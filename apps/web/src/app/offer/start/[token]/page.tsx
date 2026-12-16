import { OfferStartClient } from "@/components/offer/offer-start-client";
import {
  OFFER_FAILURE_COPY,
  OfferPublicMessage,
  OfferPublicShell,
  OfferSummaryCard,
} from "@/components/offer/offer-public-shell";
import { getOfferStarterContext } from "@/lib/recruitment/offer-candidate";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const context = await getOfferStarterContext(token);

  if (context.state !== "ok") {
    const copy = OFFER_FAILURE_COPY[context.state];
    return (
      <OfferPublicShell heading="Tax, super, and bank">
        <OfferPublicMessage description={copy.description} title={copy.title} />
      </OfferPublicShell>
    );
  }

  const { summary } = context;

  return (
    <OfferPublicShell heading="Tax, super, and bank">
      <OfferSummaryCard
        basicSalary={summary.basicSalary}
        candidateName={summary.candidateName}
        currencyCode={summary.currencyCode}
        jobTitle={summary.jobTitle}
        organizationName={summary.organizationName}
        startDate={summary.startDate}
      >
        <p className="text-sm text-muted-foreground">
          Enter your tax file number, bank account, and super membership before your first day. You
          do not need an employee login.
        </p>
      </OfferSummaryCard>
      <OfferStartClient token={token} />
    </OfferPublicShell>
  );
}
