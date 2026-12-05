import { formatMoney, type DisplayCurrency } from "@/lib/money";
import type { PayrunDetail } from "@/lib/payroll/queries";

function formatAmount(value: number) {
  return value.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function StatutoryPair({
  label,
  employee,
  employer,
}: {
  label: string;
  employee: number;
  employer: number;
}) {
  return (
    <div className="rounded-lg border border-[var(--border-primary)]/60 bg-[var(--surface-muted)]/35 px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="mt-1 space-y-0.5 text-xs tabular-nums leading-tight">
        <p>
          <span className="mr-1 text-[10px] font-medium uppercase text-muted-foreground">EE</span>
          {formatAmount(employee)}
        </p>
        <p>
          <span className="mr-1 text-[10px] font-medium uppercase text-muted-foreground">ER</span>
          {formatAmount(employer)}
        </p>
      </div>
    </div>
  );
}

function SingleStat({ label, value, side }: { label: string; value: number; side: "EE" | "ER" }) {
  return (
    <div className="rounded-lg border border-[var(--border-primary)]/60 bg-[var(--surface-muted)]/35 px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 text-xs tabular-nums">
        <span className="mr-1 text-[10px] font-medium uppercase text-muted-foreground">{side}</span>
        {formatAmount(value)}
      </p>
    </div>
  );
}

export function PayrunTotalsSummary({
  totals,
  employeeCount,
  country = "MY",
  currency = "MYR",
}: {
  totals: PayrunDetail["totals"];
  employeeCount: number;
  country?: "MY" | "AU";
  currency?: DisplayCurrency;
}) {
  const showStatutory = country === "MY";
  const totalDeductions = country === "AU" ? (totals.paygWithholding ?? 0) : totals.gross - totals.net;
  const employerStatutory =
    totals.epfEmployer + totals.socsoEmployer + totals.eisEmployer + totals.hrdfEmployer;

  return (
    <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-primary)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-primary)] bg-[var(--surface-muted)]/50 px-4 py-2">
        <p className="text-sm font-medium text-foreground">Payrun summary</p>
        <p className="text-xs text-muted-foreground">
          {employeeCount} employee line{employeeCount === 1 ? "" : "s"}
        </p>
      </div>

      <div className="grid sm:grid-cols-2">
        <div className="border-b border-[var(--border-primary)] px-4 py-3 sm:border-b-0 sm:border-r">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Gross pay
          </p>
          <p className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight">
            {formatMoney(totals.gross, currency)}
          </p>
        </div>
        <div className="border-b border-[var(--border-primary)] bg-[var(--accent-primary)]/5 px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--accent-primary)]">
            Net pay
          </p>
          <p className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-[var(--accent-primary)]">
            {formatMoney(totals.net, currency)}
          </p>
        </div>
      </div>

      {country === "AU" ? (
        <div className="grid grid-cols-2 gap-2 border-b border-[var(--border-primary)] p-3 sm:grid-cols-3 lg:grid-cols-5">
          <SingleStat label="PAYG" side="EE" value={totals.paygWithholding ?? 0} />
          <SingleStat label="Super (SG)" side="ER" value={totals.superGuarantee ?? 0} />
        </div>
      ) : showStatutory ? (
        <div className="grid grid-cols-2 gap-2 border-b border-[var(--border-primary)] p-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatutoryPair employee={totals.epfEmployee} employer={totals.epfEmployer} label="EPF" />
          <StatutoryPair
            employee={totals.socsoEmployee}
            employer={totals.socsoEmployer}
            label="SOCSO"
          />
          <StatutoryPair employee={totals.eisEmployee} employer={totals.eisEmployer} label="EIS" />
          <SingleStat label="PCB" side="EE" value={totals.pcb} />
          <SingleStat label="HRDF" side="ER" value={totals.hrdfEmployer} />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-[var(--surface-muted)]/30 px-4 py-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Employee deductions{" "}
            <span className="font-medium tabular-nums text-foreground">
              {formatMoney(totalDeductions, currency)}
            </span>
          </span>
          {totals.overtime && totals.overtime > 0 ? (
            <span>
              Total overtime{" "}
              <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatMoney(totals.overtime, currency)}
              </span>
            </span>
          ) : null}
        </div>
        {country === "AU" ? (
          <span>
            Super (employer){" "}
            <span className="font-medium tabular-nums text-foreground">
              {formatMoney(totals.superGuarantee ?? 0, currency)}
            </span>
          </span>
        ) : showStatutory ? (
          <span>
            Employer statutory{" "}
            <span className="font-medium tabular-nums text-foreground">
              {formatMoney(employerStatutory, currency)}
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
