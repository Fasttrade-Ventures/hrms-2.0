import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { firstNameFromFullName, getCurrentEmployeeDetail, greetingForHour } from "@/lib/employees/self";
import { getComplianceWatchRows } from "@/lib/hr/documents";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { currencyPrefix } from "@/lib/money";
import { loadOrganizationCurrency } from "@/lib/organization-display";


export type HrActionQueueRow = {
  id: string;
  type: string;
  typeTone: "leave" | "claim" | "ot" | "late" | "neutral";
  employeeName: string;
  details: string;
  timeLabel: string;
  href: string;
};

export type HrComplianceRow = {
  id: string;
  dateLabel: string;
  title: string;
  subtitle: string;
};

export type HrDashboardData = {
  greeting: string;
  firstName: string;
  heroDescription: string;
  activeEmployees: number;
  branchCount: number;
  pendingRequests: number;
  docsExpiring: number;
  estimatedPayout: string;
  actionQueue: HrActionQueueRow[];
  workforce: {
    presentPct: number;
    onLeavePct: number;
    absentPct: number;
    presentCount: number;
    onLeaveCount: number;
    absentCount: number;
    totalEmployees: number;
  };
  compliance: HrComplianceRow[];
  topbarSubtitle: string;
};

function formatRelativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  const now = Date.now();
  const hours = Math.floor((now - then) / (1000 * 60 * 60));
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  if (hours < 48) return "Yesterday";
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function requestTypeTone(type: string): HrActionQueueRow["typeTone"] {
  if (type === "leave") return "leave";
  if (type === "claim") return "claim";
  if (type === "overtime") return "ot";
  if (type === "late" || type === "attendance") return "late";
  return "neutral";
}

function requestTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    leave: "Leave",
    claim: "Claim",
    overtime: "OT",
    late: "Late",
    attendance: "Late",
    replacement_credit: "Credit",
  };
  return labels[type] ?? type;
}

/** Review opens the HR operations detail for the pending approval step. */
function actionReviewHref(stepId: string): string {
  return `/hr/operations/${stepId}`;
}

export async function getHrDashboardData(): Promise<HrDashboardData> {
  await requireRole("hr_administrator");
  const organizationId = await requireOrganizationId();
  const supabase = await createClient();
  const employee = await getCurrentEmployeeDetail();
  const firstName = firstNameFromFullName(employee?.fullName, employee?.email);
  const hour = new Date().getHours();

  const today = new Date().toISOString().slice(0, 10);

  const [
    employeesRes,
    branchesRes,
    pendingRes,
    salariesRes,
    queueRes,
    attendanceRes,
    leaveTodayRes,
    complianceWatch,
  ] = await Promise.all([
    supabase
      .from("employees")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("status", "active"),
    supabase.from("branches").select("id", { count: "exact", head: true }).eq("organization_id", organizationId),
    supabase
      .from("approval_requests")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("status", "pending"),
    supabase
      .from("employees")
      .select("employee_profiles(basic_salary)")
      .eq("organization_id", organizationId)
      .eq("status", "active"),
    supabase
      .from("approval_steps")
      .select(
        `id, approval_requests!inner(
          id, request_type, requester_employee_id, submitted_at, created_at, payload, status,
          employees!approval_requests_requester_employee_id_fkey(full_name, email)
        )`,
      )
      .eq("organization_id", organizationId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("attendance_records")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("work_date", today)
      .not("clock_in_at", "is", null),
    supabase
      .from("leave_requests")
      .select("employee_id")
      .eq("organization_id", organizationId)
      .eq("status", "approved")
      .lte("start_date", today)
      .gte("end_date", today),
    getComplianceWatchRows(),
  ]);

  const liveEmployees = employeesRes.count ?? 0;
  const liveBranches = branchesRes.count ?? 0;
  const livePending = pendingRes.count ?? 0;
  const liveComplianceIssues = complianceWatch.issuesCount;

  const activeEmployees = liveEmployees;
  const branchCount = liveBranches;
  const pendingRequests = livePending;
  const docsExpiring = liveComplianceIssues;

  let payoutTotal = 0;
  for (const row of salariesRes.data ?? []) {
    const profile = Array.isArray(row.employee_profiles)
      ? row.employee_profiles[0]
      : row.employee_profiles;
    payoutTotal += Number((profile as { basic_salary?: string | number } | null)?.basic_salary ?? 0);
  }
  const currency = await loadOrganizationCurrency(supabase, organizationId);
  const prefix = currencyPrefix(currency);
  const estimatedPayout =
    payoutTotal > 0
      ? payoutTotal >= 1000
        ? `${prefix}${Math.round(payoutTotal / 1000)}k`
        : `${prefix}${Math.round(payoutTotal)}`
      : `${prefix}0`;

  const onLeaveCount = new Set((leaveTodayRes.data ?? []).map((r) => r.employee_id)).size;
  const presentCount = attendanceRes.count ?? 0;
  const totalEmployees = liveEmployees || activeEmployees;
  const absentCount = Math.max(0, totalEmployees - presentCount - onLeaveCount);
  const hasWorkforceSignal = presentCount > 0 || onLeaveCount > 0;
  const denom = Math.max(totalEmployees, 1);
  const presentPct = hasWorkforceSignal ? Math.min(100, Math.round((presentCount / denom) * 100)) : 0;
  const onLeavePct = hasWorkforceSignal ? Math.min(100, Math.round((onLeaveCount / denom) * 100)) : 0;
  const absentPct = hasWorkforceSignal ? Math.max(0, 100 - presentPct - onLeavePct) : 0;

  const liveQueue: HrActionQueueRow[] = (queueRes.data ?? [])
    .filter((row) => {
      const record = row as unknown as { approval_requests: Record<string, unknown> | Record<string, unknown>[] };
      const request = Array.isArray(record.approval_requests)
        ? record.approval_requests[0]
        : record.approval_requests;
      return request?.status === "pending";
    })
    .map((row) => {
    const record = row as unknown as {
      id: string;
      approval_requests: Record<string, unknown>;
    };
    const request = record.approval_requests;
    const requestData = (Array.isArray(request) ? request[0] : request) as Record<string, unknown>;
    const emp = Array.isArray(requestData.employees) ? requestData.employees[0] : requestData.employees;
    const employeeName =
      (emp as { full_name?: string; email?: string } | null)?.full_name ??
      (emp as { email?: string } | null)?.email ??
      "Employee";
    const payload = (requestData.payload ?? {}) as Record<string, unknown>;
    const submittedAt = String(requestData.submitted_at ?? requestData.created_at ?? new Date().toISOString());
    const stepId = String(record.id);

    return {
      id: String(requestData.id),
      type: requestTypeLabel(String(requestData.request_type)),
      typeTone: requestTypeTone(String(requestData.request_type)),
      employeeName,
      details: summarizeQueueDetails(String(requestData.request_type), payload, currency),
      timeLabel: formatRelativeTime(submittedAt),
      href: actionReviewHref(stepId),
    };
  });

  const actionQueue = liveQueue;
  const compliance = complianceWatch.rows;

  const heroDescription =
    livePending > 0 && liveComplianceIssues > 0
      ? `${pendingRequests} pending org requests, ${docsExpiring} document compliance issues, and payroll ready to review.`
      : livePending > 0
        ? `${pendingRequests} pending org requests need HR attention.`
        : liveComplianceIssues > 0
          ? `${docsExpiring} document compliance issues need follow-up.`
          : "Organization metrics are up to date. Review payroll and compliance when needed.";

  return {
    greeting: greetingForHour(hour),
    firstName: firstName || "there",
    heroDescription,
    activeEmployees,
    branchCount,
    pendingRequests,
    docsExpiring,
    estimatedPayout,
    actionQueue,
    workforce: {
      presentPct,
      onLeavePct,
      absentPct,
      presentCount,
      onLeaveCount,
      absentCount,
      totalEmployees,
    },
    compliance,
    topbarSubtitle: `Organization-wide · ${activeEmployees} employees · ${branchCount} branches`,
  };
}

function summarizeQueueDetails(
  type: string,
  payload: Record<string, unknown>,
  currency: "MYR" | "AUD",
): string {
  if (type === "leave") {
    return `${payload.leaveTypeName ?? "Leave"} · manager pending`;
  }
  if (type === "claim") {
    return `Claim · ${currencyPrefix(currency)}${payload.amount ?? "0"}`;
  }
  if (type === "overtime") {
    return `OT · ${payload.hours ?? "0"}h`;
  }
  if (type === "late") {
    return `Late arrival · ${payload.requestDate ?? ""}`;
  }
  if (type === "attendance") {
    return `Manual attendance · ${payload.requestDate ?? ""}`;
  }
  return "Pending review";
}
