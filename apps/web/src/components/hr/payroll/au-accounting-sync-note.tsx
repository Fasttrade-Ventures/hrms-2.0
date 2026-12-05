import type { AuAccountingSyncStatus } from "@/lib/integrations/au-payroll/sync";

function providerLabel(provider: AuAccountingSyncStatus["provider"]): string {
  return provider === "xero_payroll_au" ? "Xero Payroll AU" : "MYOB AccountRight";
}

/** Shows the Xero or MYOB push result. The pay run stays locked either way. */
export function AuAccountingSyncNote({ syncs }: { syncs: AuAccountingSyncStatus[] }) {
  if (syncs.length === 0) return null;

  return (
    <div className="space-y-2 rounded-lg border p-4">
      <p className="text-sm font-medium">Accounting push</p>
      <ul className="space-y-2 text-sm text-muted-foreground">
        {syncs.map((sync) => (
          <li key={sync.provider}>
            {providerLabel(sync.provider)}:{" "}
            {sync.status === "sent"
              ? `Pushed${sync.externalId ? ` (${sync.externalId})` : ""}.`
              : sync.status === "failed"
                ? `Push failed. ${sync.lastError ?? "The accounting system rejected the pay run."} The pay run stays locked. The hours CSV is still on the payroll page.`
                : "Push in progress."}
          </li>
        ))}
      </ul>
    </div>
  );
}
