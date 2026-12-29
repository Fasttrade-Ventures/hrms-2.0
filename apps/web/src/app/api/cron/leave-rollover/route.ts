import { authorizeCron } from "@/lib/cron/authorize";
import { NextResponse } from "next/server";
import { runLeaveJobWithRetry } from "@/lib/leave/annual-leave-balance";
import { performYearEndCarryForward, performCarryForwardExpiry } from "@/lib/leave/rollover";
import { processNotificationOutbox } from "@/lib/notifications/process-outbox";

export async function GET(request: Request) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const asOf = searchParams.get("asOf") || undefined;
  const orgId = searchParams.get("orgId") || undefined;
  const yearParam = searchParams.get("targetYear");
  const targetYear = yearParam ? Number(yearParam) : undefined;
  const dryRun = searchParams.get("dryRun") === "true";
  const mode = searchParams.get("mode") || "all"; // 'rollover' | 'expiry' | 'all'

  const startMs = Date.now();
  let carryForwardResult = null;
  let expiryResult = null;

  if (mode === "all" || mode === "rollover") {
    carryForwardResult = await runLeaveJobWithRetry(() =>
      performYearEndCarryForward({ targetYear, organizationId: orgId, dryRun }),
    );
  }

  if (mode === "all" || mode === "expiry") {
    expiryResult = await performCarryForwardExpiry({
      asOfDate: asOf,
      organizationId: orgId,
      dryRun,
    });
  }

  const notificationsSent = dryRun ? null : await processNotificationOutbox(50);
  const elapsedMs = Date.now() - startMs;

  return NextResponse.json({
    ok: true,
    carryForward: carryForwardResult,
    expiry: expiryResult,
    notificationsSent,
    elapsedMs,
  });
}

export const POST = GET;
