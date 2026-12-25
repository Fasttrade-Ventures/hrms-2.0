"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ModuleKey } from "@hrms/platform";

import { PortalIcon, type PortalIconName } from "@/components/portal/portal-icons";

type HrQuickAction = {
  href: string;
  label: string;
  hint: string;
  icon: PortalIconName;
  module?: ModuleKey;
};

const ACTIONS: HrQuickAction[] = [
  { href: "/hr/employees/create", label: "Add employee", hint: "Invite & onboard staff", icon: "employees" },
  { href: "/hr/payroll/new", label: "New pay run", hint: "Start monthly payroll cycle", icon: "payroll", module: "payroll" },
  { href: "/hr/apply-behalf", label: "Apply on behalf", hint: "Submit leave, claim, or OT", icon: "apply-behalf" },
  { href: "/hr/announcements", label: "Post announcement", hint: "Publish company notice", icon: "announcements", module: "announcements" },
  { href: "/hr/employees/import", label: "Bulk CSV import", hint: "Upload multiple employees", icon: "reports" },
];

export function HrQuickNew({ enabledModules }: { enabledModules?: ModuleKey[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const allowed = enabledModules ? new Set(enabledModules) : null;
  const visibleActions = ACTIONS.filter((item) => !item.module || !allowed || allowed.has(item.module));

  useEffect(() => {
    if (!open) return;
    function onDocClick(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (visibleActions.length === 0) return null;

  return (
    <div className="relative" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3 text-[13px] font-semibold text-white shadow-xs transition-colors hover:bg-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
        onClick={() => setOpen((prev) => !prev)}
        type="button"
      >
        <span aria-hidden="true" className="text-base leading-none">+</span>
        <span className="hidden sm:inline">New</span>
      </button>

      {open ? (
        <div
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-60 rounded-2xl border border-[var(--border-primary)] bg-[var(--surface-card)] p-1.5 shadow-[var(--shadow-elevated)]"
          role="menu"
        >
          <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
            HR quick actions
          </p>
          {visibleActions.map((action) => (
            <Link
              className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--surface-accent-soft)] focus-visible:bg-[var(--surface-accent-soft)] focus-visible:outline-none"
              href={action.href}
              key={action.href}
              onClick={() => setOpen(false)}
              role="menuitem"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--surface-muted)] text-[var(--accent-primary)]">
                <PortalIcon className="size-4" name={action.icon} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-[var(--foreground-primary)]">
                  {action.label}
                </span>
                <span className="block truncate text-[11px] text-[var(--foreground-muted)]">
                  {action.hint}
                </span>
              </span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
