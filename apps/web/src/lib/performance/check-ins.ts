import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { CheckInData } from "./check-in-types";

// Appraisal goals have binary status. Show actual progress across the
// nearest active cycle's goals, not a made-up percentage for a single goal.
async function goalProgress(
  org: string,
  employee: string,
  today: string,
): Promise<CheckInData["goal"]> {
  const db = await createClient();
  const { data } = await db
    .from("review_cycles")
    .select("name,due_date,appraisal_goals!inner(status)")
    .eq("organization_id", org)
    .eq("appraisal_goals.organization_id", org)
    .eq("appraisal_goals.employee_id", employee)
    .is("closed_at", null)
    .lte("period_start", today)
    .gte("period_end", today)
    .order("due_date")
    .limit(1)
    .maybeSingle();
  if (!data?.appraisal_goals.length) return null;
  const goals = data.appraisal_goals;
  const done = goals.filter((goal) => goal.status === "done").length;
  return {
    name: `${data.name} · ${done} of ${goals.length} goals`,
    progress: Math.round((100 * done) / goals.length),
    due: data.due_date,
  };
}

export async function loadCheckIns(portal: CheckInData["portal"]): Promise<CheckInData> {
  const session = await requireRole(portal === "hr" ? "hr_administrator" : portal);
  const org = await requireOrganizationId();
  if (org !== session.membership.organizationId) throw new Error("Select your own organisation.");
  const { data, error } = await createAdminClient().rpc("performance_cycle_data", {
    p_org: org,
    p_user: session.user.id,
    p_portal: portal,
  });
  if (error || !data) throw new Error("Could not load check-ins. Please try again.");
  const result = data as CheckInData;
  result.goal =
    portal === "employee" && result.viewer
      ? await goalProgress(org, result.viewer.id, result.today)
      : null;
  return result;
}
