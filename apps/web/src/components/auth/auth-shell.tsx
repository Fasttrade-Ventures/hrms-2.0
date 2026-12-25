import type { ReactNode } from "react";

import { CheckIcon, CircleCheckIcon } from "./auth-icons";
import { AuthBrand } from "./auth-primitives";

export type AuthBrandPanelProps = {
  headline: string;
  subhead: string;
  features?: readonly string[];
  rules?: readonly string[];
  note?: string;
  centered?: boolean;
  inviteMeta?: {
    organizationLabel?: string;
    organizationName: string;
    roleLabel: string;
  };
};

function FeatureList({ items, icon = "check" }: { items: readonly string[]; icon?: "check" | "rule" }) {
  const Icon = icon === "rule" ? CircleCheckIcon : CheckIcon;

  return (
    <ul className="space-y-3.5">
      {items.map((item) => (
        <li className="flex items-center gap-2.5 text-sm text-[var(--foreground-inverse-muted)]" key={item}>
          <Icon className="shrink-0 text-[var(--foreground-inverse-accent)]" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function AuthBrandPanel({
  headline,
  subhead,
  features,
  rules,
  note,
  centered = false,
  inviteMeta,
}: AuthBrandPanelProps) {
  return (
    <aside className="relative hidden min-h-screen w-[520px] shrink-0 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#1f4830] via-[#1b3d28] to-[#132b1c] px-14 py-16 text-[var(--foreground-inverse)] lg:flex">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#3a7c54]/25 blur-3xl"
      />
      <div className={`relative space-y-10 ${centered ? "my-auto" : ""}`}>
        {!centered ? <AuthBrand inverted /> : null}

        <div className="space-y-4">
          <h2 className="whitespace-pre-line text-[42px] font-bold leading-[1.12] tracking-tight">
            {headline}
          </h2>
          <p className="max-w-md text-[15px] leading-relaxed text-[#cfe0d5]">{subhead}</p>
        </div>

        {inviteMeta ? (
          <div className="space-y-2 rounded-2xl border border-white/10 bg-white/10 p-5 backdrop-blur-xs">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-[#b7d6c2]">
              {inviteMeta.organizationLabel ?? "ORGANIZATION"}
            </p>
            <p className="text-base font-semibold text-white">
              {inviteMeta.organizationName}
            </p>
            <p className="text-[13px] text-[#cfe0d5]">{inviteMeta.roleLabel}</p>
          </div>
        ) : null}
      </div>

      {!centered && features?.length ? <div className="relative"><FeatureList items={features} /></div> : null}
      {!centered && rules?.length ? <div className="relative"><FeatureList icon="rule" items={rules} /></div> : null}
      {note ? <p className="relative max-w-md text-[13px] leading-relaxed text-[#b7d6c2]">{note}</p> : null}
    </aside>
  );
}

export function AuthShell({
  brand,
  children,
}: {
  brand: AuthBrandPanelProps;
  children: ReactNode;
}) {
  return (
    <div className="auth-theme flex min-h-screen bg-[#f6f7f4]">
      <AuthBrandPanel {...brand} />

      <main className="flex min-h-screen flex-1 flex-col items-center justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="w-full max-w-[440px] rounded-3xl border border-[#e4e9e1] bg-white p-6 shadow-[0_1px_2px_rgba(16,36,24,0.04),0_16px_40px_-18px_rgba(16,36,24,0.12)] sm:p-9">
          <div className="mb-7 lg:hidden">
            <AuthBrand />
          </div>
          <div className="flex flex-col gap-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
