"use client";

import type { CSSProperties, ReactNode } from "react";

import { EditLineDialog } from "@/components/hr/payroll/edit-line-dialog";
import { EditPcbDialog } from "@/components/hr/payroll/edit-pcb-dialog";
import { currencySymbolLabel, type DisplayCurrency } from "@/lib/money";
import { anomalyLabel } from "@/lib/payroll/anomaly-labels";
import type { PayrunLineItem } from "@/lib/payroll/queries";
import { cn } from "@/lib/utils";

function formatAmount(value: string | number) {
  return Number(value).toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const NUMERIC_COLUMN_KEYS = new Set([
  "gross",
  "basicEdit",
  "overtime",
  "epf",
  "socso",
  "eis",
  "pcb",
  "hrdf",
  "net",
]);

type ColumnDef = { key: string; label: string; align?: "left" | "right" };

function getColumns(
  editable: boolean,
  showStatutory: boolean,
  currency: DisplayCurrency,
): ColumnDef[] {
  const columns: ColumnDef[] = [
    { key: "employee", label: "Employee", align: "left" },
    { key: "gross", label: "Gross", align: "right" },
  ];

  if (editable) {
    columns.push({
      key: "basicEdit",
      label: `Basic (${currencySymbolLabel(currency)})`,
      align: "right",
    });
  }

  columns.push({
    key: "overtime",
    label: `OT (${currencySymbolLabel(currency)})`,
    align: "right",
  });
  if (showStatutory) {
    columns.push(
      { key: "epf", label: "EPF", align: "right" },
      { key: "socso", label: "SOCSO", align: "right" },
      { key: "eis", label: "EIS", align: "right" },
      { key: "pcb", label: "PCB", align: "right" },
      { key: "hrdf", label: "HRDF", align: "right" },
    );
  }
  columns.push({
    key: "net",
    label: showStatutory ? "Take-home" : "Net",
    align: "right",
  });

  return columns;
}

function getGridStyle(editable: boolean, showStatutory: boolean): CSSProperties {
  if (!showStatutory) {
    return {
      gridTemplateColumns: editable
        ? "minmax(13rem, 2.2fr) minmax(6rem, 1fr) minmax(8.5rem, 1.1fr) minmax(6rem, 1fr) minmax(6.5rem, 1.1fr)"
        : "minmax(13rem, 2.2fr) minmax(6rem, 1fr) minmax(6rem, 1fr) minmax(6.5rem, 1.1fr)",
    };
  }
  return {
    gridTemplateColumns: editable
      ? "minmax(11rem, 1.8fr) minmax(5.5rem, 0.85fr) minmax(8.5rem, 1.1fr) minmax(4.75rem, 0.75fr) minmax(5.25rem, 0.85fr) minmax(5.25rem, 0.85fr) minmax(4.75rem, 0.75fr) minmax(13.5rem, 2fr) minmax(4.25rem, 0.65fr) minmax(5.75rem, 0.95fr)"
      : "minmax(13rem, 2.2fr) minmax(6rem, 1fr) minmax(5.5rem, 0.9fr) minmax(6rem, 1fr) minmax(6rem, 1fr) minmax(5rem, 0.9fr) minmax(5rem, 0.9fr) minmax(5rem, 0.9fr) minmax(6.5rem, 1.1fr)",
  };
}

function GridRow({
  editable,
  showStatutory,
  compact,
  className,
  children,
}: {
  editable: boolean;
  showStatutory: boolean;
  compact?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid w-full items-start gap-x-3 px-4",
        compact ? "py-2.5" : "py-3.5",
        className,
      )}
      style={getGridStyle(editable, showStatutory)}
    >
      {children}
    </div>
  );
}

function GridCell({
  columnKey,
  align,
  className,
  children,
}: {
  columnKey: string;
  align?: "left" | "right";
  className?: string;
  children: ReactNode;
}) {
  const textAlign = align ?? (NUMERIC_COLUMN_KEYS.has(columnKey) ? "right" : "left");

  return (
    <div className={cn("min-w-0", textAlign === "right" ? "text-right" : "text-left", className)}>
      {children}
    </div>
  );
}

function StatutoryCell({
  employee,
  employer,
}: {
  employee: string | number;
  employer: string | number;
}) {
  return (
    <div className="inline-flex flex-col items-end space-y-0.5 text-xs tabular-nums leading-tight">
      <div>
        <span className="mr-1 text-[10px] font-medium uppercase text-muted-foreground">EE</span>
        {formatAmount(employee)}
      </div>
      <div>
        <span className="mr-1 text-[10px] font-medium uppercase text-muted-foreground">ER</span>
        {formatAmount(employer)}
      </div>
    </div>
  );
}

function EmployeeCell({ item }: { item: PayrunLineItem }) {
  const flags = (item.anomalyFlags ?? []).map(anomalyLabel);
  return (
    <div className="min-w-0 pr-2">
      <p
        className={cn("truncate text-sm font-medium", item.requiresResolution && "text-amber-700")}
        title={[`${item.employeeNumber} · ${item.employeeName}`, ...flags].join("\n")}
      >
        {item.employeeName}
        {item.requiresResolution ? " ⚠" : ""}
      </p>
      <p className="truncate text-xs text-muted-foreground">
        {item.employeeNumber}
        {item.branchName ? ` · ${item.branchName}` : ""}
      </p>
      {flags.length > 0 ? (
        <p className="truncate text-xs text-amber-700" data-testid="payrun-line-flags" title={flags.join("\n")}>
          {flags.join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

function buildRowCells(item: PayrunLineItem, options: { editable: boolean; payrunId?: string }) {
  const basicAmount = Number(item.basicPay ?? item.grossPay);
  const otAmount = Number(item.overtimePay ?? 0);

  const cells: Record<string, ReactNode> = {
    employee: <EmployeeCell item={item} />,
    gross: <span className="text-xs tabular-nums">{formatAmount(item.grossPay)}</span>,
    overtime:
      otAmount > 0 ? (
        <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
          {formatAmount(otAmount)}
        </span>
      ) : (
        <span className="text-xs text-muted-foreground tabular-nums">-</span>
      ),
    epf: <StatutoryCell employee={item.epfEmployee} employer={item.epfEmployer} />,
    socso: <StatutoryCell employee={item.socsoEmployee} employer={item.socsoEmployer} />,
    eis: <StatutoryCell employee={item.eisEmployee} employer={item.eisEmployer} />,
    pcb: <span className="text-xs tabular-nums">{formatAmount(item.pcb)}</span>,
    hrdf: <span className="text-xs tabular-nums">{formatAmount(item.hrdfEmployer)}</span>,
    net: (
      <span className="text-sm font-semibold tabular-nums text-foreground">
        {formatAmount(item.netPay)}
      </span>
    ),
  };

  if (options.editable) {
    cells.basicEdit = (
      <div className="flex justify-end">
        <EditLineDialog
          componentCode="BASIC"
          currentAmount={basicAmount}
          payrunId={options.payrunId}
          payrunItemId={item.id}
        />
      </div>
    );
    cells.pcb = (
      <div className="min-w-0 overflow-hidden">
        <EditPcbDialog
          autoAmount={item.pcbAutoAmount}
          currentAmount={Number(item.pcb)}
          manualAmount={item.pcbManualAmount}
          overrideReason={item.pcbOverrideReason}
          payrunId={options.payrunId}
          payrunItemId={item.id}
        />
      </div>
    );
  }

  return cells;
}

function sumField(items: PayrunLineItem[], field: keyof PayrunLineItem) {
  return items.reduce((total, item) => total + Number(item[field] ?? 0), 0);
}

export function PayrunLinesTable({
  items,
  editable = false,
  payrunId,
  totalsOverride,
  country = "MY",
  currency = "MYR",
}: {
  items: PayrunLineItem[];
  /** Australian companies do not show EPF, SOCSO, EIS, PCB or HRDF. */
  country?: "MY" | "AU";
  currency?: DisplayCurrency;
  editable?: boolean;
  payrunId?: string;
  totalsOverride?: {
    gross: number;
    overtime?: number;
    epfEmployee: number;
    epfEmployer: number;
    socsoEmployee: number;
    socsoEmployer: number;
    eisEmployee: number;
    eisEmployer: number;
    pcb: number;
    hrdfEmployer: number;
    net: number;
  };
}) {
  const showStatutory = country === "MY";
  const columns = getColumns(editable, showStatutory, currency);
  const totals = totalsOverride ?? {
    gross: sumField(items, "grossPay"),
    overtime: sumField(items, "overtimePay" as keyof PayrunLineItem),
    epfEmployee: sumField(items, "epfEmployee"),
    epfEmployer: sumField(items, "epfEmployer"),
    socsoEmployee: sumField(items, "socsoEmployee"),
    socsoEmployer: sumField(items, "socsoEmployer"),
    eisEmployee: sumField(items, "eisEmployee"),
    eisEmployer: sumField(items, "eisEmployer"),
    pcb: sumField(items, "pcb"),
    hrdfEmployer: sumField(items, "hrdfEmployer"),
    net: sumField(items, "netPay"),
  };

  const totalsCells: Record<string, ReactNode> = {
    employee: (
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Totals
      </span>
    ),
    gross: <span className="text-xs font-semibold tabular-nums">{formatAmount(totals.gross)}</span>,
    overtime: (
      <span className="text-xs font-semibold tabular-nums">
        {totals.overtime && totals.overtime > 0 ? (
          <span className="text-emerald-600 dark:text-emerald-400">
            {formatAmount(totals.overtime)}
          </span>
        ) : (
          "-"
        )}
      </span>
    ),
    epf: <StatutoryCell employee={totals.epfEmployee} employer={totals.epfEmployer} />,
    socso: <StatutoryCell employee={totals.socsoEmployee} employer={totals.socsoEmployer} />,
    eis: <StatutoryCell employee={totals.eisEmployee} employer={totals.eisEmployer} />,
    pcb: <span className="text-xs font-semibold tabular-nums">{formatAmount(totals.pcb)}</span>,
    hrdf: (
      <span className="text-xs font-semibold tabular-nums">
        {formatAmount(totals.hrdfEmployer)}
      </span>
    ),
    net: <span className="text-sm font-semibold tabular-nums">{formatAmount(totals.net)}</span>,
    basicEdit: null,
  };

  return (
    <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-primary)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]">
      <div className="border-b border-[var(--border-primary)] bg-[var(--surface-muted)] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">Employee lines ({items.length})</p>
            {editable ? (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                Draft · editable
              </span>
            ) : null}
          </div>
          <div className="text-right">
            {editable ? (
              <p className="text-xs text-muted-foreground">
                {showStatutory ? (
                  <>
                    Change basic salary or <span className="font-medium text-foreground">PCB</span>{" "}
                    on draft lines.
                  </>
                ) : (
                  "Change basic salary on draft lines."
                )}
              </p>
            ) : null}
            {showStatutory ? (
              <p className="text-xs text-muted-foreground">
                EE = employee · ER = employer · Take-home = after EE statutory
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="w-full overflow-x-auto">
          <div
            className={
              showStatutory ? (editable ? "min-w-[82rem]" : "min-w-[62rem]") : "min-w-[36rem]"
            }
          >
            <GridRow
              className="border-b border-[var(--border-primary)] bg-[var(--surface-muted)]/60"
              compact
              editable={editable}
              showStatutory={showStatutory}
            >
              {columns.map((column) => (
                <GridCell columnKey={column.key} key={column.key} align={column.align}>
                  <span className="text-xs font-medium uppercase tracking-wide text-[var(--foreground-muted)]">
                    {column.label}
                  </span>
                </GridCell>
              ))}
            </GridRow>

            <div className="divide-y divide-[var(--border-primary)]">
              {items.map((item) => {
                const cells = buildRowCells(item, { editable, payrunId });
                return (
                  <GridRow
                    compact={editable}
                    editable={editable}
                    key={item.id}
                    showStatutory={showStatutory}
                  >
                    {columns.map((column) => (
                      <GridCell columnKey={column.key} key={column.key} align={column.align}>
                        {cells[column.key]}
                      </GridCell>
                    ))}
                  </GridRow>
                );
              })}
            </div>

            <GridRow
              className="border-t border-[var(--border-primary)] bg-[var(--surface-muted)]/50"
              compact
              editable={editable}
              showStatutory={showStatutory}
            >
              {columns.map((column) => (
                <GridCell columnKey={column.key} key={column.key} align={column.align}>
                  {totalsCells[column.key]}
                </GridCell>
              ))}
            </GridRow>
          </div>
        </div>
      ) : (
        <p className="px-4 py-6 text-sm text-[var(--foreground-muted)]">No rows to display.</p>
      )}
    </div>
  );
}
