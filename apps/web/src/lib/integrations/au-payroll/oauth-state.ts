import { timingSafeEqual } from "node:crypto";

/** Rejects a callback whose state was not the value saved before the redirect. */
export function assertOauthState(saved: string | null | undefined, received: string | null | undefined): void {
  if (!saved || !received || saved.length !== received.length) {
    throw new Error("OAuth state does not match.");
  }
  const same = timingSafeEqual(Buffer.from(saved), Buffer.from(received));
  if (!same) throw new Error("OAuth state does not match.");
}
