import { notFound } from "next/navigation";
import { RequestDetail } from "@/components/employee/request-detail";
import { DetailMetric, Fact } from "@/components/employee/detail";
import { workplaceDate } from "@/components/employee/workplace";
import { DollarSign } from "@/components/portal/product-icons";
import { getClaim, getApprovalTimeline } from "@/lib/employee/requests";
import { requireModule } from "@/lib/entitlements";
import { formatMoney } from "@/lib/money";
import { getOrganizationDisplay } from "@/lib/organization-display";

export default async function ClaimDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  await requireModule("claims");
  const { requestId } = await params;
  const [request, { currency }] = await Promise.all([
    getClaim(requestId),
    getOrganizationDisplay(),
  ]);

  if (!request) {
    notFound();
  }

  const timeline = request.approvalRequestId
    ? await getApprovalTimeline(request.approvalRequestId).catch(() => [])
    : [];

  const amount = formatMoney(request.amount, currency);
  const date = workplaceDate(request.receiptDate);
  const mileage = request.isMileage;
  const distance = request.distanceKm != null ? `${request.distanceKm} km` : null;
  const rate =
    request.ratePerKm != null ? `${formatMoney(request.ratePerKm, currency)} / km` : null;
  return (
    <RequestDetail
      request={request}
      title={request.claimTypeName}
      kind="claim"
      identifier={amount}
      back={["Back to Claims", "/employee/claims"]}
      timeline={timeline}
      note={request.description}
      attachment={{ id: request.receiptFileId, name: request.receiptFileName }}
      summary={
        <DetailMetric
          label={mileage ? "Mileage reimbursement" : "Claim amount"}
          icon={<DollarSign />}
          value={amount}
        >
          <div className="tl-head flex-wrap">
            {date}
            <span>
              {mileage ? [distance, rate].filter(Boolean).join(" · ") : request.claimTypeName}
            </span>
          </div>
        </DetailMetric>
      }
    >
      <Fact label="Expense type">{request.claimTypeName}</Fact>
      <Fact label={mileage ? "Travel date" : "Receipt date"}>{date}</Fact>
      {mileage && (
        <>
          <Fact label="Distance">{distance}</Fact>
          <Fact label="Applied rate">{rate}</Fact>
          <Fact label="Origin">{request.origin}</Fact>
          <Fact label="Destination">{request.destination}</Fact>
        </>
      )}
      <Fact label="Claim amount">{amount}</Fact>
    </RequestDetail>
  );
}
