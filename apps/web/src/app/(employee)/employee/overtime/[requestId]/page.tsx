import { notFound } from "next/navigation";
import { RequestDetail } from "@/components/employee/request-detail";
import { DetailMetric, Fact } from "@/components/employee/detail";
import { workplaceDate } from "@/components/employee/workplace";
import { Clock } from "@/components/portal/product-icons";
import { durationLabel } from "@/lib/employee/time-display";
import { getOvertimeRequest, getApprovalTimeline } from "@/lib/employee/requests";
import { requireModule } from "@/lib/entitlements";

export default async function OvertimeDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  await requireModule("ot");
  const { requestId } = await params;
  const request = await getOvertimeRequest(requestId);

  if (!request) {
    notFound();
  }

  const timeline = request.approvalRequestId
    ? await getApprovalTimeline(request.approvalRequestId).catch(() => [])
    : [];

  const date = workplaceDate(request.workDate);
  const duration = durationLabel(Math.round(Number(request.hours) * 60) * 60);
  return (
    <RequestDetail
      request={request}
      title="Overtime request"
      kind="overtime"
      identifier={`${date} · ${duration}`}
      back={["Back to Overtime", "/employee/overtime"]}
      timeline={timeline}
      note={request.reason}
      summary={
        <DetailMetric label="Overtime worked" icon={<Clock />} value={duration}>
          <div className="tl-head">
            {date}
            <span>{request.rateType}× rate</span>
          </div>
        </DetailMetric>
      }
    >
      <Fact label="Work date">{date}</Fact>
      <Fact label="Hours worked">
        {request.hours} {Number(request.hours) === 1 ? "hour" : "hours"}
      </Fact>
      <Fact label="Overtime rate">{request.rateType}×</Fact>
    </RequestDetail>
  );
}
