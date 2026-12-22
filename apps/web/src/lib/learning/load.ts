import { requireModule } from "@/lib/entitlements";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  EmployeeLearningData,
  HrLearningData,
  LearningPortal,
  ManagerLearningData,
} from "./types";

type Loaded = {
  employee: EmployeeLearningData;
  manager: ManagerLearningData;
  hr: HrLearningData;
};

export async function loadLearning<P extends LearningPortal>(portal: P): Promise<Loaded[P]> {
  await requireModule("learning");
  const session = await requireRole(portal === "hr" ? "hr_administrator" : portal);
  const org = await requireOrganizationId();
  if (org !== session.membership.organizationId) throw new Error("Select your own organisation.");
  const { data, error } = await createAdminClient().rpc("learning_data", {
    p_org: org,
    p_user: session.user.id,
    p_portal: portal,
  });
  if (error || !data) throw new Error("Could not load learning. Please try again.");
  return data as Loaded[P];
}
