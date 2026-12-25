import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AuCompliancePayrun = {
  id: string;
  label: string;
  href?: string;
  locked: boolean;
};

/** STP and super downloads. Links are enabled only for a locked pay run. */
export function AuComplianceDownloads({ payruns }: { payruns: AuCompliancePayrun[] }) {
  const visible = payruns.length > 0 ? payruns : [{ id: "none", label: "No locked pay run", locked: false }];

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="text-sm font-medium">STP and super files</p>
      <p className="text-sm text-muted-foreground">
        Download the pay event and the super contribution file after the pay run is locked. Hirix HR
        does not send either file to the ATO.
      </p>
      <ul className="space-y-3">
        {visible.map((payrun) => (
          <li className="flex flex-wrap items-center gap-2" key={payrun.id}>
            {payrun.href ? (
              <a className="min-w-40 text-sm underline-offset-4 hover:underline" href={payrun.href}>
                {payrun.label}
              </a>
            ) : (
              <span className="min-w-40 text-sm">{payrun.label}</span>
            )}
            {payrun.locked ? (
              <>
                <a
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  href={`/api/hr/payroll/au-stp?payrunId=${payrun.id}`}
                >
                  STP pay event
                </a>
                <a
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  href={`/api/hr/payroll/au-super?payrunId=${payrun.id}`}
                >
                  Super contribution
                </a>
              </>
            ) : (
              <>
                <Button disabled size="sm" type="button" variant="outline">
                  STP pay event
                </Button>
                <Button disabled size="sm" type="button" variant="outline">
                  Super contribution
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
