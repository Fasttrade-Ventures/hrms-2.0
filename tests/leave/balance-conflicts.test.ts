import { describe, expect, it, vi } from "vitest";

import { performMonthlyLeaveAccrual } from "@/lib/leave/accrual";
import { runLeaveJobWithRetry } from "@/lib/leave/annual-leave-balance";
import { performYearEndCarryForward } from "@/lib/leave/rollover";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/audit/log-event", () => ({ logAuditEvent: vi.fn() }));
vi.mock("@/lib/notifications/queue", () => ({ queueNotification: vi.fn() }));
vi.mock("@/lib/approvals/service", () => ({ resolveUserIdForEmployee: vi.fn(async () => null) }));

type Row = Record<string, unknown>;

/** In-memory tables. `beforeUpdate` stands in for another writer getting there first. */
function fakeDb(tables: Record<string, Row[]>, beforeUpdate?: () => void) {
  return {
    from(table: string) {
      const rows = (tables[table] ??= []);
      const filters: Array<(row: Row) => boolean> = [];
      let patch: Row | undefined;
      const run = () => {
        if (patch) beforeUpdate?.();
        const matched = rows.filter((row) => filters.every((filter) => filter(row)));
        const update = patch;
        if (update) matched.forEach((row) => Object.assign(row, update));
        return matched.map((row) => ({ ...row }));
      };
      const add = (filter: (row: Row) => boolean) => {
        filters.push(filter);
        return query;
      };
      const query = {
        select: () => query,
        insert(row: Row) {
          const saved = { id: `row-${rows.length}`, ...row };
          rows.push(saved);
          return add((candidate) => candidate === saved);
        },
        update(values: Row) {
          patch = values;
          return query;
        },
        eq: (column: string, value: unknown) => add((row) => row[column] === value),
        is: (column: string, value: unknown) => add((row) => (row[column] ?? null) === value),
        gte: (column: string, value: string) => add((row) => String(row[column]) >= value),
        lte: (column: string, value: string) => add((row) => String(row[column]) <= value),
        maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
        single: async () => ({ data: run()[0] ?? null, error: null }),
        then: (resolve: (result: unknown) => void) => resolve({ data: run(), error: null }),
      };
      return query;
    },
  } as never;
}

function setup() {
  const employee = {
    id: "emp-1",
    organization_id: "org-1",
    status: "active",
    annual_leave_entitlement: 14.04,
    annual_leave_carry_forward: 0,
  };
  const tables: Record<string, Row[]> = {
    employees: [employee],
    leave_types: [
      {
        id: "lt-1",
        organization_id: "org-1",
        name: "Annual Leave",
        entitlement_days: 14,
        accrual_frequency: "monthly",
        monthly_accrual_rate: 1.17,
        carry_forward_enabled: true,
        max_carry_forward_days: 5,
      },
    ],
  };
  return { employee, tables };
}

describe("January rollover and accrual", () => {
  it.each(["rollover first", "accrual first"])("gives the same balance with %s", async (order) => {
    const { employee, tables } = setup();
    const client = fakeDb(tables);
    const jobs = [
      () => performYearEndCarryForward({ targetYear: 2027, client }),
      () => performMonthlyLeaveAccrual({ asOfDate: "2027-01-01", client }),
    ];
    if (order === "accrual first") jobs.reverse();
    for (const job of jobs) await job();

    expect(employee.annual_leave_entitlement).toBe(1.17);
    expect(employee.annual_leave_carry_forward).toBe(5);
  });

  it("does not overwrite a balance that changed mid-run, and succeeds on the second pass", async () => {
    const { employee, tables } = setup();
    let interfered = false;
    const client = fakeDb(tables, () => {
      if (interfered) return;
      interfered = true;
      employee.annual_leave_entitlement = 20;
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await runLeaveJobWithRetry(
      () => performMonthlyLeaveAccrual({ asOfDate: "2027-02-01", client }),
      0,
    );

    expect(result.firstPass?.failedCount).toBe(1);
    expect(result.failedCount).toBe(0);
    expect(employee.annual_leave_entitlement).toBe(21.17);
    expect(tables.leave_balance_audit_logs).toHaveLength(1);
  });
});
