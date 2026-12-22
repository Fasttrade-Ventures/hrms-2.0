import { REQUEST_TYPE_LABELS } from "@/lib/approvals/types";

export type NotificationRow = {
  id: string;
  template: string;
  payload: Record<string, unknown>;
  status: string;
  createdAt: string;
};

export function formatNotificationMessage(row: NotificationRow): string {
  switch (row.template) {
    case "checkin.submitted":
      return "A team member submitted a check-in for your review.";
    case "checkin.completed":
      return "Your manager shared feedback on your check-in.";
    case "checkin.reminder":
      return "Your check-in is ready. Share your update with your manager.";
    case "checkin.task":
      return "You have a new check-in action item.";
    case "learning.assigned":
      return "You have a new course to complete.";
    case "learning.reminder":
      return "Your manager sent a reminder about a course.";
  }
  if (row.template === "recognition.received")
    return "You received recognition. Open your note to read it.";
  if (row.template === "approval.pending") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const requesterName = row.payload.requesterName ? String(row.payload.requesterName) : null;
    const summary = row.payload.requestSummary ? String(row.payload.requestSummary) : null;
    if (requesterName && summary) {
      return `${requesterName}: ${summary} awaiting your approval.`;
    }
    if (requesterName) {
      return `${requesterName} submitted a ${label.toLowerCase()} request awaiting your approval.`;
    }
    return `${label} request awaiting your approval.`;
  }
  if (row.template === "approval.approve") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const summary = row.payload.requestSummary ? String(row.payload.requestSummary) : null;
    return summary
      ? `Your ${label.toLowerCase()} request (${summary}) was approved.`
      : `Your ${label.toLowerCase()} request was approved.`;
  }
  if (row.template === "approval.reject") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const summary = row.payload.requestSummary ? String(row.payload.requestSummary) : null;
    return summary
      ? `Your ${label.toLowerCase()} request (${summary}) was rejected.`
      : `Your ${label.toLowerCase()} request was rejected.`;
  }
  if (row.template === "approval.cancel") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const actorName = row.payload.actorName ? String(row.payload.actorName) : null;
    return actorName
      ? `${actorName} cancelled their ${label.toLowerCase()} request.`
      : `Your ${label.toLowerCase()} request was cancelled.`;
  }
  if (row.template === "approval.revoke") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const actorName = row.payload.actorName ? String(row.payload.actorName) : null;
    return actorName
      ? `${actorName} revoked their approved ${label.toLowerCase()} request.`
      : `Your ${label.toLowerCase()} request was revoked.`;
  }
  if (row.template === "announcement.published")
    return String(row.payload.title ?? "New announcement");
  if (row.template === "document_compliance_employee") {
    const documentType = String(row.payload.documentType ?? "document");
    const status = String(row.payload.status ?? "missing");
    return `Your ${documentType} is ${status}.`;
  }
  if (row.template === "document_compliance_hr") {
    const employeeName = String(row.payload.employeeName ?? "Employee");
    const documentType = String(row.payload.documentType ?? "document");
    const status = String(row.payload.status ?? "missing");
    return `${employeeName}'s ${documentType} is ${status}.`;
  }
  if (row.template === "payroll.payslip_available") {
    const year = Number(row.payload.periodYear ?? 0);
    const month = Number(row.payload.periodMonth ?? 0);
    if (year && month) return `Your ${year}-${String(month).padStart(2, "0")} payslip is ready.`;
    return "Your payslip is ready.";
  }
  if (row.template === "employee.probation_ending") {
    return String(row.payload.message ?? "An employee's probation is ending.");
  }
  if (row.template === "leave.balance_reminder") {
    return String(row.payload.message ?? "Your leave balance needs attention.");
  }
  if (row.template === "attendance.tardy") {
    const shiftStart = String(row.payload.shiftStart ?? "09:00");
    const graceMinutes = Number(row.payload.graceMinutes ?? 0);
    const graceText = graceMinutes > 0 ? ` (grace ended after ${graceMinutes}m)` : "";
    return `Tardiness alert: You have not clocked in for today's shift starting at ${shiftStart}${graceText}.`;
  }
  if (row.template === "celebration.birthday") {
    return String(row.payload.message ?? "Happy birthday from Hirix HR.");
  }
  if (row.template === "celebration.anniversary") {
    return String(row.payload.message ?? "Happy work anniversary from Hirix HR.");
  }
  if (row.template === "celebration.digest") {
    return String(row.payload.message ?? "Someone on the team has a celebration today.");
  }
  return row.template;
}
