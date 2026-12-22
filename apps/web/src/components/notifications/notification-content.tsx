import {
  Bell,
  Calendar,
  Clock,
  DollarSign,
  FileText,
  Info,
  Megaphone,
} from "@/components/portal/product-icons";
import type { NotificationRow } from "@/lib/notifications/types";
import { REQUEST_TYPE_LABELS } from "@/lib/approvals/types";
import { formatNotificationMessage } from "@/lib/notifications/types";
export function getNotificationText(row: NotificationRow): { title: string; message: string } {
  if (row.template.startsWith("checkin.")) {
    return { title: "Performance check-in", message: formatNotificationMessage(row) };
  }
  if (row.template === "recognition.received") {
    return { title: "New recognition", message: formatNotificationMessage(row) };
  }
  if (row.template.startsWith("learning.")) {
    return {
      title: row.template === "learning.reminder" ? "Learning reminder" : "New course",
      message: formatNotificationMessage(row),
    };
  }
  if (row.template === "approval.pending") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const requesterName = row.payload.requesterName ? String(row.payload.requesterName) : null;
    const summary = row.payload.requestSummary ? String(row.payload.requestSummary) : null;
    return {
      title: requesterName ? `${requesterName} · ${label} pending` : `${label} pending approval`,
      message: summary
        ? `${summary} is awaiting your approval.`
        : `${label} request is awaiting your approval.`,
    };
  }
  if (row.template === "approval.approve") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const summary = row.payload.requestSummary ? String(row.payload.requestSummary) : null;
    return {
      title: `${label} approved`,
      message: summary
        ? `Your ${label.toLowerCase()} request (${summary}) was approved.`
        : `Your ${label.toLowerCase()} request was approved.`,
    };
  }
  if (row.template === "approval.reject") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const summary = row.payload.requestSummary ? String(row.payload.requestSummary) : null;
    return {
      title: `${label} rejected`,
      message: summary
        ? `Your ${label.toLowerCase()} request (${summary}) was rejected.`
        : `Your ${label.toLowerCase()} request was rejected.`,
    };
  }
  if (row.template === "approval.cancel") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const actorName = row.payload.actorName ? String(row.payload.actorName) : null;
    return {
      title: `${label} request cancelled`,
      message: actorName
        ? `${actorName} cancelled their ${label.toLowerCase()} request.`
        : `Your ${label.toLowerCase()} request was cancelled.`,
    };
  }
  if (row.template === "approval.revoke") {
    const requestType = String(row.payload.requestType ?? "");
    const label = REQUEST_TYPE_LABELS[requestType as keyof typeof REQUEST_TYPE_LABELS] ?? "Request";
    const actorName = row.payload.actorName ? String(row.payload.actorName) : null;
    return {
      title: `${label} revoked by employee`,
      message: actorName
        ? `${actorName} revoked their approved ${label.toLowerCase()} request.`
        : `Your ${label.toLowerCase()} request was revoked.`,
    };
  }
  if (row.template === "announcement.published") {
    return {
      title: "New announcement",
      message: String(row.payload.title ?? "A new announcement has been posted."),
    };
  }
  if (row.template === "document_compliance_employee") {
    const documentType = String(row.payload.documentType ?? "document");
    const status = String(row.payload.status ?? "missing");
    const title =
      status === "expiring"
        ? "Document expiring"
        : status === "expired"
          ? "Document expired"
          : "Document missing";
    return {
      title,
      message: `Your ${documentType} is ${status}.`,
    };
  }
  if (row.template === "document_compliance_hr") {
    const employeeName = String(row.payload.employeeName ?? "Employee");
    const documentType = String(row.payload.documentType ?? "document");
    const status = String(row.payload.status ?? "missing");
    const title =
      status === "expiring"
        ? "Document expiring"
        : status === "expired"
          ? "Document expired"
          : "Document missing";
    return {
      title,
      message: `${employeeName}'s ${documentType} is ${status}.`,
    };
  }
  if (row.template === "payroll.payslip_available") {
    const year = Number(row.payload.periodYear ?? 0);
    const month = Number(row.payload.periodMonth ?? 0);
    const monthName = month
      ? new Date(2000, month - 1, 1).toLocaleString("en-US", { month: "long" })
      : "";
    const periodStr = monthName && year ? `${monthName} ${year}` : "";
    return {
      title: "Payslip ready",
      message: periodStr ? `${periodStr} payslip is available.` : "Your payslip is ready.",
    };
  }
  if (row.template === "employee.probation_ending") {
    return {
      title: String(row.payload.title ?? "Probation ending"),
      message: String(row.payload.message ?? "An employee's probation is ending."),
    };
  }
  if (row.template === "leave.balance_reminder") {
    return {
      title: String(row.payload.title ?? "Leave balance reminder"),
      message: String(row.payload.message ?? "Your leave balance needs attention."),
    };
  }
  if (row.template === "attendance.tardy") {
    const shiftStart = String(row.payload.shiftStart ?? "09:00");
    const graceMinutes = Number(row.payload.graceMinutes ?? 0);
    const graceText = graceMinutes > 0 ? ` (grace ended after ${graceMinutes}m)` : "";
    return {
      title: "Shift tardiness alert",
      message: `You haven't clocked in for today's shift starting at ${shiftStart}${graceText}. Please clock in or submit a late report.`,
    };
  }
  return {
    title: "Notification",
    message: formatNotificationMessage(row),
  };
}

export const GROUPS = [
  { id: "all", label: "All" },
  { id: "leave", label: "Leave Approvals" },
  { id: "claim", label: "Claim Approvals" },
  { id: "ot", label: "OT Approvals" },
  { id: "document", label: "Document Reminders" },
  { id: "announcement", label: "Announcements" },
] as const;

export function getNotificationGroup(row: NotificationRow): string {
  if (row.template.startsWith("approval.")) {
    const requestType = String(row.payload.requestType ?? "");
    if (requestType === "leave") return "leave";
    if (requestType === "claim") return "claim";
    if (requestType === "overtime") return "ot";
  }
  if (row.template.startsWith("document_compliance_")) {
    return "document";
  }
  if (row.template === "announcement.published") {
    return "announcement";
  }
  if (row.template.startsWith("attendance.")) {
    return "attendance";
  }
  return "other";
}

export function getGroupIcon(group: string, isActive = false) {
  const iconClass = `h-4 w-4 shrink-0 ${isActive ? "text-white" : ""}`;
  switch (group) {
    case "leave":
      return <Calendar className={`${iconClass} ${!isActive ? "text-emerald-600" : ""}`} />;
    case "claim":
      return <DollarSign className={`${iconClass} ${!isActive ? "text-emerald-600" : ""}`} />;
    case "ot":
      return <FileText className={`${iconClass} ${!isActive ? "text-amber-600" : ""}`} />;
    case "document":
      return <Info className={`${iconClass} ${!isActive ? "text-blue-600" : ""}`} />;
    case "announcement":
      return <Megaphone className={`${iconClass} ${!isActive ? "text-purple-600" : ""}`} />;
    case "attendance":
      return <Clock className={`${iconClass} ${!isActive ? "text-amber-600" : ""}`} />;
    default:
      return (
        <Bell className={`${iconClass} ${!isActive ? "text-[var(--foreground-muted)]" : ""}`} />
      );
  }
}
