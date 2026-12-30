import { isSaasMode } from "@hrms/platform";
import { NextResponse } from "next/server";

import { clientIpFromForwarded } from "@/lib/auth/client-ip";
import { parseSignupDetails, requestSignup } from "@/lib/auth/signup";

export async function POST(request: Request) {
  if (!isSaasMode()) {
    return NextResponse.json({ error: "Registration is disabled in standalone mode." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const ip = clientIpFromForwarded(
    request.headers.get("x-forwarded-for"),
    request.headers.get("x-real-ip"),
  );
  const result = await requestSignup(parseSignupDetails(body ?? {}), ip);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ status: "confirmation_sent" }, { status: 202 });
}
