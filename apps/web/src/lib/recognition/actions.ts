"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { requireOrganizationIdForWrite } from "@/lib/auth/organization-context";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  symbols,
  reportReasons,
  isId,
  type RecognitionCommand,
  type RecognitionResult,
} from "./types";

export async function recognitionAction(command: RecognitionCommand): Promise<RecognitionResult> {
  const invalid = { error: "Check your recognition details and try again." };
  if (!command || typeof command !== "object") return invalid;
  const admin = ["wall", "badge", "moderate"].includes(command.type);
  const session = admin
    ? await requireRole("organization_owner", "hr_administrator")
    : await requireRole("employee", "manager");
  const org = await requireOrganizationIdForWrite();
  if (org !== session.membership.organizationId) return invalid;
  const actor = { p_org: org, p_user: session.user.id };
  const db = createAdminClient();
  let success = "Saved.";
  switch (command.type) {
    case "send": {
      const { to, badgeId, isPublic, body } = command;
      if (
        !Array.isArray(to) ||
        !to.length ||
        to.length > 20 ||
        !to.every(isId) ||
        new Set(to).size !== to.length ||
        !isId(badgeId) ||
        typeof isPublic !== "boolean" ||
        typeof body !== "string" ||
        !body.trim() ||
        body.trim().length > 500 ||
        to.includes(session.membership.employeeId ?? "")
      )
        return invalid;
      const { error } = await db.rpc("send_recognition", {
        ...actor,
        p_to: to,
        p_badge: badgeId,
        p_public: isPublic,
        p_body: body.trim(),
      });
      if (error)
        return { error: "Could not send. Check the recipients and visibility, then try again." };
      success = isPublic ? "Recognition posted to the company wall." : "Private recognition sent.";
      break;
    }
    case "report":
    case "react":
    case "moderate": {
      if (!isId(command.id)) return invalid;
      let action: string;
      if (command.type === "report") {
        if (!reportReasons.some((r) => r === command.reason)) return invalid;
        action = "report";
        success = "Report sent to HR.";
      } else if (command.type === "react") {
        if (typeof command.liked !== "boolean") return invalid;
        action = command.liked ? "like" : "unlike";
      } else {
        if (typeof command.remove !== "boolean") return invalid;
        action = command.remove ? "remove" : "dismiss";
        success = command.remove ? "Post removed." : "Report dismissed.";
      }
      const { error } = await db.rpc("act_on_recognition", {
        ...actor,
        p_post: command.id,
        p_action: action,
        p_reason: command.type === "report" ? command.reason : null,
      });
      if (error) return { error: "Could not update this post. Refresh and try again." };
      break;
    }
    case "badge": {
      const { id, name, icon } = command;
      if (
        (id !== undefined && !isId(id)) ||
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 38 ||
        !symbols.some((s) => s === icon)
      )
        return invalid;
      const values = { name: name.trim(), icon };
      const table = db.from("recognition_badges");
      const query = id
        ? table.update(values).eq("organization_id", org).eq("id", id)
        : table.insert({ ...values, organization_id: org });
      const { error } = await query.select("id").single();
      if (error)
        return {
          error:
            error.code === "23505"
              ? "A badge with that name already exists."
              : "Could not save this badge.",
        };
      success = "Badge saved.";
      break;
    }
    case "wall": {
      if (typeof command.enabled !== "boolean") return invalid;
      const { error } = await db
        .from("recognition_settings")
        .update({ wall_enabled: command.enabled })
        .eq("organization_id", org)
        .select("organization_id")
        .single();
      if (error) return { error: "Could not update the company wall." };
      success = command.enabled ? "Company wall enabled." : "Company wall disabled.";
      break;
    }
    default:
      return invalid;
  }
  for (const portal of ["employee", "manager", "hr"]) revalidatePath(`/${portal}/recognition`);
  revalidatePath("/employee/dashboard");
  return { success };
}
