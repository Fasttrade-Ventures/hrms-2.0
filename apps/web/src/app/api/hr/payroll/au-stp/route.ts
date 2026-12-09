import { NextResponse } from "next/server";

import { AUSTRALIAN_ONLY_FILE_MESSAGE } from "@/lib/payroll/exports/country-guard";
import { loadLockedAuPayRunFiles } from "@/lib/payroll/exports/au-compliance-files";

export async function GET(request: Request) {
  const payrunId = new URL(request.url).searchParams.get("payrunId") ?? "";
  try {
    const files = await loadLockedAuPayRunFiles(payrunId);
    return new NextResponse(files.stpJson, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="stp-pay-event.json"',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not build the STP file.";
    const status = message === AUSTRALIAN_ONLY_FILE_MESSAGE ? 404 : 400;
    return new NextResponse(message, { status });
  }
}
