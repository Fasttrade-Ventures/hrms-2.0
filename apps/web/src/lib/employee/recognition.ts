import { createClient } from "@/lib/supabase/server";

export type RecognitionNote = {
  id: string;
  kind: "peer" | "manager";
  body: string;
  createdAt: string;
  fromName: string;
};

export type RecognitionColleague = {
  id: string;
  fullName: string;
  employeeNumber: string;
};

type AuthorRelation = { full_name: string | null } | { full_name: string | null }[] | null;

function authorName(relation: AuthorRelation): string {
  const row = Array.isArray(relation) ? relation[0] : relation;
  const name = row?.full_name?.trim();
  return name || "Colleague";
}

export async function listReceivedRecognitions(input: {
  organizationId: string;
  employeeId: string;
}): Promise<RecognitionNote[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recognitions")
    .select(
      "id, kind, body, created_at, from_employee:employees!recognitions_from_employee_id_fkey(full_name)",
    )
    .eq("organization_id", input.organizationId)
    .eq("to_employee_id", input.employeeId)
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id as string,
    kind: row.kind === "manager" ? "manager" : "peer",
    body: row.body as string,
    createdAt: row.created_at as string,
    fromName: authorName(row.from_employee as AuthorRelation),
  }));
}

export async function loadRecognitionHome(input: {
  organizationId: string;
  employeeId: string;
}): Promise<{
  notes: RecognitionNote[];
  colleagues: RecognitionColleague[];
  notesUnavailable: boolean;
  colleaguesUnavailable: boolean;
}> {
  const [notesResult, colleaguesResult] = await Promise.allSettled([
    listReceivedRecognitions(input),
    listRecognitionColleagues(input),
  ]);

  return {
    notes: notesResult.status === "fulfilled" ? notesResult.value : [],
    colleagues: colleaguesResult.status === "fulfilled" ? colleaguesResult.value : [],
    notesUnavailable: notesResult.status === "rejected",
    colleaguesUnavailable: colleaguesResult.status === "rejected",
  };
}

export async function listRecognitionColleagues(input: {
  organizationId: string;
  employeeId: string;
}): Promise<RecognitionColleague[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, full_name, employee_number")
    .eq("organization_id", input.organizationId)
    .eq("status", "active")
    .neq("id", input.employeeId)
    .order("full_name", { ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id as string,
    fullName: (row.full_name as string) || "Colleague",
    employeeNumber: (row.employee_number as string) || "",
  }));
}
