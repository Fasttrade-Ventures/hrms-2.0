import { NextResponse } from "next/server";
import { authorizeCron } from "@/lib/cron/authorize";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { data, error } = await createAdminClient().rpc("performance_cycle_reminders");
  if (error) {
    return NextResponse.json({ error: "Could not queue check-in reminders." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, queued: data });
}
