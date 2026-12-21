import { notFound } from "next/navigation";
import { RequestDetail } from "@/components/employee/request-detail";
import { DetailMetric, Fact } from "@/components/employee/detail";
import { workplaceDate } from "@/components/employee/workplace";
import { Clock } from "@/components/portal/product-icons";
import { shiftTime, arrivalDifference } from "@/lib/employee/time-display";
import { getEmployeeAttendanceContext } from "@/lib/employee/attendance-context";
import { getLateReport, getApprovalTimeline } from "@/lib/employee/requests";

export default async function LateReportDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const request = await getLateReport(requestId);

  if (!request) {
    notFound();
  }

  const timeline = request.approvalRequestId
    ? await getApprovalTimeline(request.approvalRequestId).catch(() => [])
    : [];

  const date = workplaceDate(request.requestDate);
  const { shift } = await getEmployeeAttendanceContext(request.requestDate).catch(() => ({
    shift: null,
  }));
  const arrival = shiftTime(request.actualArrivalTime);
  const comparison =
    shift && arrival !== "—"
      ? arrivalDifference(shift.startTime, shift.endTime, request.actualArrivalTime)
      : null;
  return (
    <RequestDetail
      request={request}
      title="Late arrival report"
      back={["Back to Report Late", "/employee/report-late"]}
      timeline={timeline}
      note={request.reason}
      summary={
        <DetailMetric label="Reported arrival" icon={<Clock />} value={arrival}>
          <div className="tl-head flex-wrap">
            {date}
            <span>{comparison}</span>
          </div>
        </DetailMetric>
      }
    >
      <Fact label="Work date">{date}</Fact>
      <Fact label="Arrival">{arrival}</Fact>
      {shift && <Fact label="Shift start">{shiftTime(shift.startTime)}</Fact>}
    </RequestDetail>
  );
}
