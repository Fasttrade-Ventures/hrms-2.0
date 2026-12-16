import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Detects whether a Supabase RPC error means the database function is not installed
 * (unmigrated DB or stale PostgREST schema cache). Errors raised inside the function,
 * including Postgres 42883 "operator does not exist", must not match, so they surface
 * instead of silently dropping to the weaker fallback path.
 */
export function isRpcUnavailableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "PGRST202") return true;
  return (error.message ?? "").toLowerCase().includes("could not find the function");
}

export type AtomicRpcResult<T> = { handled: true; data: T } | { handled: false };

/**
 * Calls one of the service_role-only atomic RPCs through the admin client.
 * Callers must have already authorized the actor; the RPCs trust their arguments.
 * Returns `{ handled: false }` when the RPC is unavailable so callers can run their CAS fallback.
 */
export async function callAtomicRpc<T>(
  fn: string,
  args: Record<string, unknown>,
): Promise<AtomicRpcResult<T>> {
  const admin = createAdminClient() as unknown as
    | {
        rpc?: (
          name: string,
          params: Record<string, unknown>,
        ) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
      }
    | undefined;
  if (typeof admin?.rpc !== "function") return { handled: false };

  const { data, error } = await admin.rpc(fn, args);
  if (error) {
    if (isRpcUnavailableError(error)) return { handled: false };
    throw new Error(error.message ?? `RPC ${fn} failed.`);
  }
  return { handled: true, data: data as T };
}
