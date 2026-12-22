import { NextResponse } from "next/server";

import { authorizeCron } from "@/lib/cron/authorize";
import { runLetterSignatureMaintenance } from "@/lib/letters/signature-requests";

export async function GET(request: Request) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runLetterSignatureMaintenance(new Date());
    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json(
      { error: "Could not process letter signature requests." },
      { status: 500 },
    );
  }
}
