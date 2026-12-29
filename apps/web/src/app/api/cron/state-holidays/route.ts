import { authorizeCron } from "@/lib/cron/authorize";
import { NextResponse } from "next/server";

import { syncBranchesWithYears } from "@/lib/hr/sync-state-holidays";

export async function GET(request: Request) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const yearParam = new URL(request.url).searchParams.get("year");
  let years: number[];

  if (yearParam !== null && yearParam.trim() !== "") {
    const parsedYear = Number(yearParam);
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      return NextResponse.json({ error: "Invalid year parameter." }, { status: 400 });
    }
    years = [parsedYear];
  } else {
    const currentYear = new Date().getUTCFullYear();
    years = [currentYear, currentYear + 1];
  }

  const result = await syncBranchesWithYears(years);
  return NextResponse.json({ ok: result.failed === 0, years, ...result });
}
