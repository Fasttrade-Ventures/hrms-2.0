import { beforeEach, describe, expect, it, vi } from "vitest";

const { auditLogs, queuedNotifications, statusLogs } = vi.hoisted(() => ({
  auditLogs: [] as any[],
  queuedNotifications: [] as any[],
  statusLogs: [] as any[],
}));

const mockCreateClient = vi.fn();
const mockCreateAdminClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => mockCreateClient(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => mockCreateAdminClient(),
}));

vi.mock("@/lib/audit/log-event", () => ({
  logAuditEvent: async (event: any) => {
    auditLogs.push(event);
  },
}));

vi.mock("@/lib/notifications/queue", () => ({
  queueNotification: async (notif: any) => {
    queuedNotifications.push(notif);
  },
}));

vi.mock("@/lib/auth/session", () => ({
  requireRoleOrPermission: vi.fn().mockResolvedValue(undefined),
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "user-1" } }),
}));

vi.mock("@/lib/auth/organization-context", () => ({
  requireOrganizationIdForWrite: vi.fn().mockResolvedValue("org-1"),
}));

import { actOnApproval } from "@/lib/approvals/service";
import { reassignPendingApprovalsForManagerChange } from "@/lib/approvals/reassign";
import { transitionEmployeeRequestStatus } from "@/lib/employee/request-transition";
import { deletePayrun, submitPayrunForReview } from "@/lib/payroll/workflow";
import { isRpcUnavailableError } from "@/lib/supabase/rpc-fallback";

describe("Concurrency guards & atomic CAS behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateClient.mockReset();
    mockCreateAdminClient.mockReset();
    auditLogs.length = 0;
    queuedNotifications.length = 0;
    statusLogs.length = 0;
  });

  it("allows only one concurrent actOnApproval caller to win on a claim step (CAS fallback)", async () => {
    const stepRow = {
      id: "step-1",
      organization_id: "org-1",
      approval_request_id: "req-1",
      step_order: 1,
      status: "pending",
      approver_employee_id: "mgr-1",
      timeout_days: 3,
    };
    const requestRow = {
      id: "req-1",
      organization_id: "org-1",
      status: "pending",
      request_type: "claim",
      requester_employee_id: "emp-1",
      payload: { sourceTable: "claims", sourceId: "claim-1", amount: 50 },
    };
    const claimRow = {
      id: "claim-1",
      organization_id: "org-1",
      status: "pending",
    };

    mockCreateClient.mockImplementation(async () => ({
      from: (table: string) => {
        if (table === "approval_steps") {
          return {
            select: () => {
              const filters: Record<string, any> = {};
              const q: any = {
                eq: (col: string, val: any) => {
                  filters[col] = val;
                  return q;
                },
                gt: () => q,
                order: async () => ({ data: [], error: null }),
                maybeSingle: async () => ({
                  data:
                    filters.id === stepRow.id
                      ? { ...stepRow, approval_requests: { ...requestRow } }
                      : null,
                  error: null,
                }),
              };
              return q;
            },
            update: (patch: Record<string, any>) => {
              const filters: Record<string, any> = {};
              const q: any = {
                eq: (col: string, val: any) => {
                  filters[col] = val;
                  return q;
                },
                select: () => ({
                  maybeSingle: async () => {
                    if (
                      filters.id === stepRow.id &&
                      filters.organization_id === stepRow.organization_id &&
                      stepRow.status === filters.status
                    ) {
                      Object.assign(stepRow, patch);
                      return { data: { id: stepRow.id }, error: null };
                    }
                    return { data: null, error: null };
                  },
                }),
              };
              return q;
            },
          };
        }

        if (table === "approval_requests") {
          return {
            update: (patch: Record<string, any>) => {
              const filters: Record<string, any> = {};
              const q: any = {
                eq: (col: string, val: any) => {
                  filters[col] = val;
                  return q;
                },
                select: () => ({
                  maybeSingle: async () => {
                    if (
                      filters.id === requestRow.id &&
                      requestRow.status === filters.status
                    ) {
                      Object.assign(requestRow, patch);
                      return { data: { id: requestRow.id }, error: null };
                    }
                    return { data: null, error: null };
                  },
                }),
              };
              return q;
            },
          };
        }

        if (table === "claims") {
          return {
            update: (patch: Record<string, any>) => {
              const filters: Record<string, any> = {};
              const q: any = {
                eq: (col: string, val: any) => {
                  filters[col] = val;
                  return q;
                },
                in: (col: string, vals: any[]) => {
                  filters[`in_${col}`] = vals;
                  return new Promise((resolve) => {
                    if (
                      filters.id === claimRow.id &&
                      (!filters.in_status || filters.in_status.includes(claimRow.status))
                    ) {
                      Object.assign(claimRow, patch);
                    }
                    resolve({ error: null });
                  });
                },
              };
              return q;
            },
          };
        }

        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
        };
      },
    }));

    const results = await Promise.allSettled([
      actOnApproval({
        stepId: "step-1",
        actorEmployeeId: "mgr-1",
        actorUserId: "user-mgr",
        organizationId: "org-1",
        event: "approve",
        comment: "Manager A",
      }),
      actOnApproval({
        stepId: "step-1",
        actorEmployeeId: "hr-emp",
        actorUserId: "user-hr",
        organizationId: "org-1",
        event: "approve",
        comment: "HR Override B",
        hrOverride: true,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason.message).toBe(
      "This approval step has already been actioned.",
    );
    expect(claimRow.status).toBe("approved");
    expect(requestRow.status).toBe("approved");
    expect(auditLogs).toHaveLength(1);
  });

  it("rethrows concurrency errors from act_on_approval_atomic RPC without falling back", async () => {
    const updateSpy = vi.fn();
    const userRpc = vi.fn();
    const adminRpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "This approval step has already been actioned." },
    });
    mockCreateAdminClient.mockReturnValue({ rpc: adminRpc });

    mockCreateClient.mockResolvedValue({
      rpc: userRpc,
      from: (table: string) => {
        if (table === "approval_steps") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  gt: () => ({
                    order: async () => ({ data: [], error: null }),
                  }),
                  maybeSingle: async () => ({
                    data: {
                      id: "step-1",
                      step_order: 1,
                      status: "pending",
                      approver_employee_id: "mgr-1",
                      approval_request_id: "req-1",
                      timeout_days: 3,
                      approval_requests: {
                        id: "req-1",
                        status: "pending",
                        request_type: "claim",
                        requester_employee_id: "emp-1",
                        payload: { sourceTable: "claims", sourceId: "claim-1" },
                      },
                    },
                    error: null,
                  }),
                }),
              }),
            }),
            update: updateSpy,
          };
        }
        return {};
      },
    });

    await expect(
      actOnApproval({
        stepId: "step-1",
        actorEmployeeId: "mgr-1",
        actorUserId: "user-mgr",
        organizationId: "org-1",
        event: "approve",
      }),
    ).rejects.toThrow("This approval step has already been actioned.");

    expect(updateSpy).not.toHaveBeenCalled();
    expect(auditLogs).toHaveLength(0);
    // The RPC is service_role-only; it must never go through the user-session client.
    expect(userRpc).not.toHaveBeenCalled();
    expect(adminRpc).toHaveBeenCalledWith(
      "act_on_approval_atomic",
      expect.objectContaining({ p_step_id: "step-1", p_actor_employee_id: "mgr-1", p_hr_override: false }),
    );
  });

  it("only treats a missing function as RPC-unavailable", () => {
    expect(isRpcUnavailableError({ code: "PGRST202", message: "x" })).toBe(true);
    expect(
      isRpcUnavailableError({ message: "Could not find the function public.act_on_approval_atomic" }),
    ).toBe(true);
    expect(
      isRpcUnavailableError({ code: "42883", message: "operator does not exist: approval_status = text" }),
    ).toBe(false);
    expect(isRpcUnavailableError({ code: "P0001", message: "Insufficient leave balance." })).toBe(false);
  });

  it("prevents concurrent cancel/revoke when CAS sees status already changed", async () => {
    const claimRow = { id: "claim-1", status: "pending" };
    const approvalReqUpdates: any[] = [];

    const supabase: any = {
      from: (table: string) => {
        if (table === "claims") {
          return {
            update: (patch: Record<string, any>) => {
              const filters: Record<string, any> = {};
              const q: any = {
                eq: (col: string, val: any) => {
                  filters[col] = val;
                  return q;
                },
                in: (col: string, vals: any[]) => {
                  filters[col] = vals;
                  return q;
                },
                select: () => ({
                  maybeSingle: async () => {
                    if (filters.status.includes(claimRow.status)) {
                      Object.assign(claimRow, patch);
                      return { data: { id: claimRow.id }, error: null };
                    }
                    return { data: null, error: null };
                  },
                }),
              };
              return q;
            },
          };
        }
        if (table === "approval_requests") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { id: "req-1", payload: {} }, error: null }),
                }),
              }),
            }),
            update: (patch: any) => {
              approvalReqUpdates.push(patch);
              const q: any = {
                eq: () => q,
                in: async () => ({ error: null }),
              };
              return q;
            },
          };
        }
        if (table === "approval_steps") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: async () => ({ data: null, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        return {};
      },
    };

    const [first, second] = await Promise.allSettled([
      transitionEmployeeRequestStatus({
        supabase,
        organizationId: "org-1",
        employeeId: "emp-1",
        actorUserId: "user-1",
        sourceTable: "claims",
        sourceId: "claim-1",
        action: "cancel",
        approvalRequestId: "req-1",
        priorStatus: "pending",
        now: "2026-12-14T00:00:00.000Z",
      }),
      transitionEmployeeRequestStatus({
        supabase,
        organizationId: "org-1",
        employeeId: "emp-1",
        actorUserId: "user-1",
        sourceTable: "claims",
        sourceId: "claim-1",
        action: "cancel",
        approvalRequestId: "req-1",
        priorStatus: "pending",
        now: "2026-12-14T00:00:00.000Z",
      }),
    ]);

    expect([first.status, second.status].sort()).toEqual(["fulfilled", "rejected"]);
    expect(approvalReqUpdates).toHaveLength(1);
  });

  it("aborts transitionPayrun and deletePayrun when CAS matches 0 rows", async () => {
    mockCreateClient.mockResolvedValue({
      from: (table: string) => {
        if (table === "payroll_payruns") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: "payrun-1",
                      status: "draft",
                      period_year: 2026,
                      period_month: 12,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
            update: () => {
              const q: any = {
                eq: () => q,
                select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
                then: (resolve: (v: any) => void) => resolve({ error: null }),
              };
              return q;
            },
            delete: () => {
              const q: any = {
                eq: () => q,
                neq: () => q,
                select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
              };
              return q;
            },
          };
        }
        if (table === "payroll_payrun_status_log") {
          return {
            insert: async (row: any) => {
              statusLogs.push(row);
              return { error: null };
            },
          };
        }
        return {};
      },
    });

    await expect(submitPayrunForReview("payrun-1", "user-1")).rejects.toThrow(
      "Payrun status changed concurrently. Please refresh and try again.",
    );
    await expect(deletePayrun("payrun-1", "user-1")).rejects.toThrow(
      "Payrun could not be deleted because it was locked or already removed.",
    );
    expect(statusLogs).toHaveLength(0);
    expect(auditLogs).toHaveLength(0);
  });

  it("skips audit logging in reassignPendingApprovalsForManagerChange when 0 pending steps match CAS", async () => {
    mockCreateAdminClient.mockReturnValue({
      from: (table: string) => {
        if (table === "approval_requests") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: async () => ({ data: [{ id: "req-1" }], error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "approval_steps") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    in: async () => ({ data: [{ id: "step-1" }], error: null }),
                  }),
                }),
              }),
            }),
            update: () => {
              const q: any = {
                eq: () => q,
                in: () => q,
                select: async () => ({ data: [], error: null }),
              };
              return q;
            },
          };
        }
        return {};
      },
    });

    await reassignPendingApprovalsForManagerChange({
      organizationId: "org-1",
      reportEmployeeId: "emp-1",
      oldManagerEmployeeId: "mgr-old",
      newManagerEmployeeId: "mgr-new",
      actorUserId: "user-hr",
    });

    expect(auditLogs).toHaveLength(0);
  });
});
