import type { NotificationPortal } from "@/lib/notifications/placeholders";
import type { NotificationRow } from "@/lib/notifications/types";

export function employeeRequestDetailHref(requestType: string, sourceId: string): string | null {
  switch (requestType) {
    case "leave":
      return `/employee/leave/${sourceId}`;
    case "claim":
      return `/employee/claims/${sourceId}`;
    case "overtime":
      return `/employee/overtime/${sourceId}`;
    case "replacement_credit":
      return "/employee/replacement-credit";
    case "late":
      return `/employee/report-late/${sourceId}`;
    case "attendance":
      return `/employee/manual-attendance/${sourceId}`;
    case "custom_form":
      return "/employee/forms";
    default:
      return null;
  }
}

export function announcementNotificationHref(
  announcementId: string,
  portal: NotificationPortal,
): string {
  if (portal === "hr") return `/hr/announcements?view=${announcementId}`;
  if (portal === "manager") return `/manager/announcements/${announcementId}`;
  return `/employee/announcements/${announcementId}`;
}

function extractAnnouncementId(row: NotificationRow): string | null {
  const announcementId = row.payload.announcementId;
  if (typeof announcementId === "string") return announcementId;

  const payloadHref = row.payload.href;
  if (typeof payloadHref === "string") {
    const match = payloadHref.match(/\/announcements\/([0-9a-f-]{36})/i);
    if (match?.[1]) return match[1];
  }

  return null;
}

export function resolveNotificationHref(
  row: NotificationRow,
  portal: NotificationPortal,
): string | null {
  if (portal === "account") {
    const payloadHref = row.payload.href;
    if (
      typeof payloadHref === "string" &&
      payloadHref.startsWith("/") &&
      !payloadHref.startsWith("/employee") &&
      !payloadHref.startsWith("/hr") &&
      !payloadHref.startsWith("/manager")
    ) {
      return payloadHref;
    }
    return null;
  }
  if (row.template.startsWith("checkin.")) {
    return row.payload.portal === "manager"
      ? "/manager/team-performance?tab=check-ins"
      : "/employee/performance?tab=check-ins";
  }
  if (row.template.startsWith("learning.")) return "/employee/learning";
  if (row.template === "recognition.received") {
    const base = portal === "manager" ? "/manager/recognition" : "/employee/recognition";
    const id = row.payload.postId;
    return (
      base + "?tab=received" + (typeof id === "string" ? "&note=" + encodeURIComponent(id) : "")
    );
  }
  if (row.template === "announcement.published") {
    const announcementId = extractAnnouncementId(row);
    if (announcementId) return announcementNotificationHref(announcementId, portal);
    return portal === "hr" ? "/hr/announcements" : null;
  }

  if (row.template === "approval.pending") {
    const stepId = row.payload.stepId;
    if (typeof stepId === "string") return `/manager/approvals/${stepId}`;
    if (portal === "manager") return "/manager/approvals";
    if (portal === "hr") return "/hr/employees";
    return null;
  }

  if (
    row.template === "approval.approve" ||
    row.template === "approval.reject" ||
    row.template === "approval.cancel" ||
    row.template === "approval.revoke"
  ) {
    const sourceId = row.payload.sourceId;
    const requestType = String(row.payload.requestType ?? "");
    if (typeof sourceId === "string" && portal === "employee") {
      return employeeRequestDetailHref(requestType, sourceId);
    }
    if (portal === "manager") {
      const stepId = row.payload.stepId;
      if (typeof stepId === "string") return `/manager/approvals/${stepId}`;
      if (typeof row.payload.href === "string" && row.payload.href.startsWith("/manager/")) {
        return row.payload.href;
      }
      return "/manager/team-calendar";
    }
    return portal === "employee" ? "/employee/leave" : null;
  }

  if (row.template === "document_compliance_employee") {
    if (portal !== "employee") return null;
    return "/employee/documents";
  }

  if (row.template === "document_compliance_hr") {
    if (portal !== "hr") return null;
    const employeeId = row.payload.employeeId;
    const documentType = row.payload.documentType;
    if (typeof employeeId === "string" && typeof documentType === "string") {
      return `/hr/documents/library?employeeId=${employeeId}&documentType=${encodeURIComponent(documentType)}`;
    }
    return "/hr/documents/compliance";
  }

  if (row.template === "asset.assigned" || row.template === "asset.returned") {
    if (portal !== "employee") return null;
    const assetId = row.payload.assetId;
    if (typeof assetId === "string") return `/employee/assets/${assetId}`;
    return "/employee/assets";
  }

  if (row.template === "asset.request") {
    if (portal !== "hr") return null;
    const assetId = row.payload.assetId;
    if (typeof assetId === "string") return `/hr/assets/${assetId}`;
    return "/hr/assets";
  }

  if (row.template === "payroll.payslip_available") {
    if (portal === "employee") return "/employee/payslips";
    return null;
  }

  if (row.template === "employee.probation_ending") {
    const employeeId = row.payload.employeeId;
    if (portal === "hr" && typeof employeeId === "string") {
      return `/hr/employees/${employeeId}/edit`;
    }
    return null;
  }

  if (row.template === "leave.balance_reminder") {
    if (portal === "employee") return "/employee/leave";
    return null;
  }

  if (row.template === "attendance.tardy") {
    if (portal === "employee") return "/employee/attendance";
    return null;
  }

  const payloadHref = row.payload.href;
  if (typeof payloadHref === "string" && payloadHref.startsWith("/")) {
    return payloadHref;
  }

  return null;
}
