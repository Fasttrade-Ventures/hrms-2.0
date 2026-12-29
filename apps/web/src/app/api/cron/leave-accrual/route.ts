import { authorizeCron } from "@/lib/cron/authorize";
import { NextResponse } from "next/server";
import { runLeaveJobWithRetry } from "@/lib/leave/annual-leave-balance";
import { performMonthlyLeaveAccrual } from "@/lib/leave/accrual";
import { processNotificationOutbox } from "@/lib/notifications/process-outbox";

export async function GET(request: Request) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const asOf = searchParams.get("asOf") || undefined;
  const orgId = searchParams.get("orgId") || undefined;
  const dryRun = searchParams.get("dryRun") === "true";

  const startMs = Date.now();
  const result = await runLeaveJobWithRetry(() =>
    performMonthlyLeaveAccrual({ asOfDate: asOf, organizationId: orgId, dryRun }),
  );

  const notificationsSent = dryRun ? null : await processNotificationOutbox(50);
  const elapsedMs = Date.now() - startMs;

  return NextResponse.json({
    ok: true,
    ...result,
    notificationsSent,
    elapsedMs,
  });
}

export const POST = GET;
