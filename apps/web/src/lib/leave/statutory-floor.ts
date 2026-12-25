import { applyEaLeaveFloor } from "@hrms/domain";

type FloorClient = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => PromiseLike<{ data: Record<string, unknown> | null }>;
      };
    };
  };
};

export type LeaveFloorContext = { isMalaysia: boolean; joinDate: string | null };

/** Malaysian organisations must give at least the Employment Act leave for the employee's service. */
export async function loadLeaveFloorContext(
  client: FloorClient,
  organizationId: string,
  employeeId: string,
): Promise<LeaveFloorContext> {
  const [{ data: org }, { data: employee }] = await Promise.all([
    client.from("organizations").select("country").eq("id", organizationId).maybeSingle(),
    client.from("employees").select("join_date").eq("id", employeeId).maybeSingle(),
  ]);
  return {
    isMalaysia: (org?.country ?? "MY") === "MY",
    joinDate: (employee?.join_date as string | null | undefined) ?? null,
  };
}

export function withStatutoryLeaveFloor(
  context: LeaveFloorContext,
  leaveTypeName: string,
  configuredDays: number,
  asOf = new Date().toISOString().slice(0, 10),
): number {
  if (!context.isMalaysia) return configuredDays;
  return applyEaLeaveFloor({ leaveTypeName, configuredDays, joinDate: context.joinDate, asOf });
}
