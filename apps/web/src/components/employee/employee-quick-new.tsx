"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import type { ModuleKey } from "@hrms/platform";

import { PortalIcon, type PortalIconName } from "@/components/portal/portal-icons";

type QuickAction = {
  href: string;
  label: string;
  icon: PortalIconName;
  module?: ModuleKey;
  highlight?: boolean;
};

const QUICK_ACTIONS: QuickAction[] = [
  { href: "/employee/leave", label: "Apply leave", icon: "leave" },
  { href: "/employee/claims", label: "Submit claim", icon: "claims", module: "claims" },
  { href: "/employee/overtime", label: "Request overtime", icon: "overtime", module: "ot" },
  { href: "/employee/manual-attendance", label: "Manual attendance", icon: "manual-attendance" },
  { href: "/employee/report-late", label: "Report late", icon: "report-late" },
  {
    href: "/employee/recognition?compose=1",
    label: "Give recognition",
    icon: "recognition",
    module: "recognition",
    highlight: true,
  },
];

export function EmployeeQuickNew({ enabledModules }: { enabledModules?: ModuleKey[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const enabled = enabledModules ? new Set(enabledModules) : null;
  const actions = QUICK_ACTIONS.filter(
    (action) => !action.module || !enabled || enabled.has(action.module),
  );

  return (
    <div className="relative hidden sm:block" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          viewBox="0 0 24 24"
        >
          <path d="M12 4v16m8-8H4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>New</span>
      </button>

      {open ? (
        <div
          className="absolute right-0 top-11 z-50 w-56 overflow-hidden rounded-2xl border border-[var(--border-primary)] bg-white p-1.5 shadow-[var(--shadow-elevated)]"
          role="menu"
        >
          {actions.map((action, index) => (
            <div key={action.href}>
              {action.highlight && index > 0 ? (
                <div className="my-1 border-t border-[var(--border-primary)]" />
              ) : null}
              <Link
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition-colors hover:bg-[var(--surface-accent-soft)] ${
                  action.highlight
                    ? "font-semibold text-[var(--accent-primary)]"
                    : "font-medium text-[var(--foreground-primary)]"
                }`}
                href={action.href}
                onClick={() => setOpen(false)}
                role="menuitem"
              >
                <PortalIcon className="h-4 w-4 shrink-0" name={action.icon} />
                <span>{action.label}</span>
              </Link>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
