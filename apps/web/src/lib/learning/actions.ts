"use server";

import { revalidatePath } from "next/cache";
import {
  requireOrganizationId,
  requireOrganizationIdForWrite,
} from "@/lib/auth/organization-context";
import { requireRole } from "@/lib/auth/session";
import { hasModule } from "@/lib/entitlements";
import { createAdminClient } from "@/lib/supabase/admin";
import { isId, type LearningCommand, type LearningResult } from "./types";

const roles = {
  enrol: "employee",
  check: "employee",
  complete: "employee",
  remind: "manager",
  save: "hr_administrator",
  assign: "hr_administrator",
} satisfies Record<LearningCommand["type"], string>;

const messages: Record<string, string> = {
  "Add a lesson before publishing": "Add at least one lesson before publishing.",
  "Answer every question": "Answer every question before checking.",
  "Knowledge check not passed": "Pass the knowledge check before completing this lesson.",
  "Finish earlier lessons first": "Finish the earlier lessons first.",
  "Already reminded today": "You’ve already sent a reminder for this course today.",
  "Due date is in the past": "Choose a due date from today onwards.",
  "No employees match": "No active employees match this audience.",
  "Invalid lesson": "Check each lesson: it needs a title, valid link and complete questions.",
  "Course unavailable": "This course is no longer available. Refresh and try again.",
  "Lesson unavailable": "This lesson is no longer available. Refresh and try again.",
  "Reminder unavailable": "This course can’t be reminded about right now.",
};

function validIds(command: LearningCommand): boolean {
  switch (command.type) {
    case "enrol":
      return isId(command.courseId);
    case "check":
    case "complete":
      return isId(command.lessonId) && Array.isArray(command.answers);
    case "remind":
      return isId(command.employeeId) && isId(command.courseId);
    case "save":
      return (
        Boolean(command.course) && (command.course.id === undefined || isId(command.course.id))
      );
    case "assign":
      return (
        isId(command.courseId) &&
        (command.departmentId === undefined || isId(command.departmentId)) &&
        (command.employeeIds === undefined || command.employeeIds.every(isId))
      );
  }
}

export async function learningAction(command: LearningCommand): Promise<LearningResult> {
  if (!command || typeof command.type !== "string" || !Object.hasOwn(roles, command.type)) {
    return { error: "Invalid learning action." };
  }
  if (!validIds(command)) return { error: "Invalid learning action." };
  if (!(await hasModule("learning"))) return { error: "Learning is not included in your plan." };
  const session = await requireRole(roles[command.type]);
  // A knowledge check records nothing, so it stays available while billing is paused.
  const org =
    command.type === "check"
      ? await requireOrganizationId()
      : await requireOrganizationIdForWrite();
  if (org !== session.membership.organizationId) return { error: "Select your own organisation." };

  const { data, error } = await createAdminClient().rpc("learning_action", {
    p_org: org,
    p_user: session.user.id,
    p_command: command,
  });
  if (error) {
    return {
      error:
        messages[error.message] ?? "Could not save this change. Check the details and try again.",
    };
  }
  const result = (data ?? {}) as LearningResult;
  if (command.type === "check") return result;

  revalidatePath("/employee/learning");
  revalidatePath("/manager/team-learning");
  revalidatePath("/hr/learning");
  switch (command.type) {
    case "enrol":
      return { success: "Enrolled. The course is now in My learning." };
    case "complete":
      return {
        ...result,
        success: result.courseComplete
          ? "Course complete. Your record is saved."
          : "Lesson complete.",
      };
    case "remind":
      return { success: "Reminder sent." };
    case "save":
      return {
        ...result,
        success:
          command.course.status === "published"
            ? "Course published."
            : command.course.status === "archived"
              ? "Course archived."
              : "Draft saved. Only HR can see it.",
      };
    case "assign":
      return {
        ...result,
        success: `Assigned to ${result.count} ${result.count === 1 ? "employee" : "employees"}.`,
      };
  }
}
