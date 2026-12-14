/**
 * Detects whether a Supabase RPC error indicates the database function does not
 * exist yet (e.g. unmigrated local/test DB or mocked client without `.rpc`).
 * Business/concurrency errors raised inside the RPC must NOT match this.
 */
export function isRpcUnavailableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "PGRST202" || error.code === "42883") return true;
  const msg = (error.message ?? "").toLowerCase();
  return (
    msg.includes("could not find the function") ||
    (msg.includes("function ") && msg.includes("does not exist"))
  );
}
