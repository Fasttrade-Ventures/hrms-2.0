import { requireModule } from "@/lib/entitlements";
import { requireRole } from "@/lib/auth/session";
import { requireOrganizationId } from "@/lib/auth/organization-context";
import { createClient } from "@/lib/supabase/server";
import {
  isId,
  type Person,
  type RecognitionData,
  type RecognitionTab,
  type RecognitionPost,
} from "./types";

export type RecognitionQuery = Promise<Record<string, string | string[] | undefined>>;
const pageSize = 12;

async function directory(db: Awaited<ReturnType<typeof createClient>>, org: string) {
  const people = new Map<string, Person>();
  for (let start = 0; ; start += 500) {
    const { data, error } = await db
      .from("employees")
      .select("id,full_name,employee_number,departments!employees_department_id_fkey(name)")
      .eq("organization_id", org)
      .eq("status", "active")
      .order("full_name")
      .order("id")
      .range(start, start + 499);
    if (error) throw new Error("Could not load colleagues.");
    for (const row of data) {
      const department = Array.isArray(row.departments) ? row.departments[0] : row.departments;
      people.set(row.id, {
        id: row.id,
        name: row.full_name,
        number: row.employee_number,
        department: department?.name ?? "",
      });
    }
    if (data.length < 500) return people;
  }
}

export async function loadRecognition(
  portal: RecognitionData["portal"],
  params: RecognitionQuery,
): Promise<RecognitionData> {
  await requireModule("recognition");
  const hr = portal === "hr";
  const session = hr
    ? await requireRole("hr_administrator", "organization_owner")
    : await requireRole(portal);
  const org = await requireOrganizationId();
  if (org !== session.membership.organizationId)
    throw new Error("Select your own organisation to view recognition.");
  const db = await createClient();
  const query = await params;
  const [settings, company, badges, people, stats] = await Promise.all([
    db.from("recognition_settings").select("wall_enabled").eq("organization_id", org).single(),
    db.from("organizations").select("timezone").eq("id", org).single(),
    db
      .from("recognition_badges")
      .select("id,name,icon")
      .eq("organization_id", org)
      .order("position"),
    hr ? new Map<string, Person>() : directory(db, org),
    db.rpc("recognition_summary", { p_org: org, p_portal: portal }),
  ]);
  if (settings.error || company.error || badges.error || stats.error || !stats.data)
    throw new Error("Could not load recognition.");
  const wall = !!settings.data.wall_enabled;
  const viewer = people.get(session.membership.employeeId ?? "") ?? null;
  if (!hr && !viewer) throw new Error("Recognition requires an active employee profile.");
  const tabs: RecognitionTab[] = hr
    ? ["settings", "reports"]
    : [
        ...(portal === "manager" ? ["team" as const] : []),
        ...(wall ? ["wall" as const] : []),
        "received",
        "sent",
      ];
  const tab = tabs.find((t) => t === query.tab) ?? tabs[0]!;
  const page = Math.min(100000, Math.max(1, Math.floor(Number(query.page)) || 1));
  const filter = !hr && isId(query.badge) ? query.badge : "";
  const noteId = tab === "received" && isId(query.note) ? query.note : "";
  const posts: RecognitionPost[] = [];
  if (tab !== "settings") {
    const { data, error } = await db.rpc("recognition_feed", {
      p_org: org,
      p_tab: tab,
      p_offset: (page - 1) * pageSize,
      p_limit: pageSize + 1,
      p_badge: filter || null,
      p_note: noteId || null,
    });
    if (error) throw new Error("Could not load recognition posts.");
    posts.push(...data);
  }
  const summary = stats.data as Partial<RecognitionData>;
  const timeZone = company.data.timezone || "Asia/Kuala_Lumpur";
  return {
    portal,
    tab,
    wall,
    viewer,
    page,
    filter,
    noteId,
    timeZone,
    badges: badges.data,
    monthLabel: new Intl.DateTimeFormat("en-GB", {
      month: "long",
      year: "numeric",
      timeZone,
    }).format(new Date()),
    colleagues: [...people.values()].filter((p) => p.id !== viewer?.id),
    posts: posts.slice(0, pageSize),
    hasMore: posts.length > pageSize,
    sent: summary.sent ?? 0,
    received: summary.received ?? 0,
    collection: summary.collection ?? [],
    reportCount: summary.reportCount ?? 0,
    team: (summary.team ?? []).flatMap((item) => {
      const person = people.get(item.id);
      return person ? [{ ...person, lastAt: item.lastAt, thisMonth: item.thisMonth }] : [];
    }),
  };
}
