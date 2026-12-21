import { notFound } from "next/navigation";
import { RequestDetail } from "@/components/employee/request-detail";
import { DetailMetric, Fact } from "@/components/employee/detail";
import { workplaceDate } from "@/components/employee/workplace";
import { Clock } from "@/components/portal/product-icons";
import { shiftTime } from "@/lib/employee/time-display";
import { getAttendanceCorrection, getApprovalTimeline } from "@/lib/employee/requests";

export default async function AttendanceCorrectionDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const request = await getAttendanceCorrection(requestId);

  if (!request) {
    notFound();
  }

  const timeline = request.approvalRequestId
    ? await getApprovalTimeline(request.approvalRequestId).catch(() => [])
    : [];

  const date = workplaceDate(request.requestDate);
  const start = request.clockInTime ? shiftTime(request.clockInTime) : null;
  const end = request.clockOutTime ? shiftTime(request.clockOutTime) : null;
  return (
    <RequestDetail
      request={request}
      title="Manual attendance"
      back={["Back to Manual Attendance", "/employee/manual-attendance"]}
      timeline={timeline}
      note={request.reason}
      summary={
        <DetailMetric
          label={
            start && end ? "Requested times" : start ? "Requested clock-in" : "Requested clock-out"
          }
          icon={<Clock />}
          value={[start, end].filter(Boolean).join(" – ") || "—"}
        >
          {date}
        </DetailMetric>
      }
    >
      <Fact label="Work date">{date}</Fact>
      <Fact label="Clock in">{start ?? "Unchanged"}</Fact>
      <Fact label="Clock out">{end ?? "Unchanged"}</Fact>
    </RequestDetail>
  );
}
