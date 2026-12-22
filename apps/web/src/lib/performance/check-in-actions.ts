"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { requireOrganizationIdForWrite } from "@/lib/auth/organization-context";
import { requireModule } from "@/lib/entitlements";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CheckInCommand, CheckInResult } from "./check-in-types";

const roles = {
  save: ["employee"],
  review: ["manager"],
  addTask: ["manager"],
  remind: ["manager"],
  toggleTask: ["manager", "employee"],
  settings: ["hr_administrator"],
} satisfies Record<CheckInCommand["type"], string[]>;

export async function checkInAction(command: CheckInCommand): Promise<CheckInResult> {
  if (!command || typeof command.type !== "string" || !Object.hasOwn(roles, command.type)) {
    return { error: "Invalid check-in action." };
  }
  const session = await requireRole(...roles[command.type]);
  await requireModule("performance");
  const org = await requireOrganizationIdForWrite();
  if (org !== session.membership.organizationId) return { error: "Select your own organisation." };

  // The transaction checks role, current reporting relationship, form version
  // and field values together before changing state or notifying anyone.
  const { error } = await createAdminClient().rpc("performance_cycle_action", {
    p_org: org,
    p_user: session.user.id,
    p_command: command,
  });
  if (error) {
    switch (error.message) {
      case "Already reminded today":
        return { error: "You’ve already sent a reminder for this check-in today." };
      case "Check-in changed. Refresh and try again.":
      case "Task due date is in the past":
      case "Check your answers, mood and workload":
        return { error: error.message };
      case "Invalid check-in settings":
        return { error: "Use 1–10 questions of up to 160 characters each." };
      case "Review unavailable":
      case "Check-in unavailable":
      case "Check-in is not open":
      case "Check-in already submitted":
        return { error: "This check-in is no longer open. Refresh to see its status." };
      default:
        return { error: "Could not save this change. Check the details and try again." };
    }
  }
  revalidatePath("/employee/performance");
  revalidatePath("/manager/team-performance");
  revalidatePath("/hr/performance");
  if (command.type === "remind") return { success: "Reminder sent." };
  if (command.type === "addTask") return { success: "Action item shared." };
  if (command.type === "review") {
    return {
      success: command.complete
        ? "Feedback shared with your direct report."
        : "Review saved privately.",
    };
  }
  return {};
}
