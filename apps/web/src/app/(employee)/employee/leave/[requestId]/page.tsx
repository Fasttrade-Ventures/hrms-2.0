import { daysToHours } from "@hrms/domain";
import { notFound } from "next/navigation";
import { RequestDetail } from "@/components/employee/request-detail";
import { DetailMetric, Fact, DetailCard } from "@/components/employee/detail";
import { workplaceDate } from "@/components/employee/workplace";
import { Calendar } from "@/components/portal/product-icons";
import { workDateLabel } from "@/lib/employee/time-display";
import { getLeaveRequest, requireEmployeeContext } from "@/lib/employee/leave";
import { getApprovalTimeline } from "@/lib/employee/requests";
import {
  getLinkedReplacementCredits,
  isReplacementLeaveType,
} from "@/lib/leave/replacement-credit";
import { loadLeaveUnits } from "@/lib/leave/units";
import { createClient } from "@/lib/supabase/server";

export default async function LeaveDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ requestId: string }>;
  searchParams: Promise<{ submitted?: string }>;
}) {
  const { requestId } = await params;
  const query = await searchParams;
  const { organizationId } = await requireEmployeeContext();
  const request = await getLeaveRequest(requestId);

  if (!request) {
    notFound();
  }

  const [timeline, linkedCredits, units] = await Promise.all([
    request.approvalRequestId
      ? getApprovalTimeline(request.approvalRequestId).catch(() => [])
      : Promise.resolve([]),
    isReplacementLeaveType(request.leaveTypeName)
      ? getLinkedReplacementCredits(organizationId, requestId).catch(() => [])
      : Promise.resolve([]),
    createClient().then((client) => loadLeaveUnits(client, organizationId)),
  ]);

  const { startDate, endDate, days, halfDay } = request;
  const dates =
    startDate === endDate
      ? workplaceDate(startDate)
      : `${startDate.slice(0, 4) === endDate.slice(0, 4) ? workDateLabel(startDate) : workplaceDate(startDate)} – ${workplaceDate(endDate)}`;
  const hours =
    units.country === "AU" ? daysToHours(Number(days), units.standardDayHours) : null;
  const duration =
    hours === null
      ? `${days} ${halfDay ? "" : "full "}${Number(days) === 1 ? "day" : "days"}`
      : `${hours} ${hours === 1 ? "hour" : "hours"}`;
  const full = (date: string) =>
    workDateLabel(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return (
    <RequestDetail
      request={request}
      title={request.leaveTypeName}
      kind="leave"
      identifier={dates}
      back={["Back to Leave", "/employee/leave"]}
      timeline={timeline}
      notice={
        query.submitted === "1" && request.status === "pending"
          ? "Leave request submitted and pending manager approval."
          : undefined
      }
      note={request.reason}
      attachment={{ id: request.attachmentFileId, name: request.attachmentFileName }}
      summary={
        <DetailMetric label="Leave period" icon={<Calendar />} value={dates}>
          <div className="tl-head flex-wrap">
            <span>{duration}</span>
            <span>
              {halfDay
                ? "Half-day on last date"
                : workDateLabel(startDate, { weekday: "long" }) +
                  (startDate === endDate
                    ? ""
                    : " – " + workDateLabel(endDate, { weekday: "long" }))}
            </span>
          </div>
        </DetailMetric>
      }
      extra={
        linkedCredits.length > 0 && (
          <DetailCard title="Linked replacement credits">
            {linkedCredits.map((lc) => (
              <Fact
                key={lc.id}
                label={[workplaceDate(lc.workDate), lc.description].filter(Boolean).join(" · ")}
              >
                {lc.consumedDays.toFixed(1)} of {lc.creditDays.toFixed(1)} days used
              </Fact>
            ))}
          </DetailCard>
        )
      }
    >
      <Fact label="Start date">{full(startDate)}</Fact>
      <Fact label="End date">{full(endDate)}</Fact>
      <Fact label="Duration">{duration}</Fact>
    </RequestDetail>
  );
}
