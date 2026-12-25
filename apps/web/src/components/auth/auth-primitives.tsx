import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function AuthBrand({ inverted = false }: { inverted?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
          inverted ? "bg-white text-[#1b3d28]" : "bg-[#235336] text-white"
        }`}
      >
        <span className="text-lg font-bold leading-none">H</span>
      </div>
      <span
        className={`text-xl font-bold tracking-tight ${
          inverted ? "text-white" : "text-[#142b1f]"
        }`}
      >
        Hirix HR
      </span>
    </div>
  );
}

export function AuthCardHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div className="space-y-1.5">
      <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#142b1f] sm:text-[30px]">
        {title}
      </h1>
      <p className="text-sm leading-relaxed text-[#566a5f]">
        {subtitle}
      </p>
    </div>
  );
}

export function AuthPrimaryButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`flex h-11 w-full items-center justify-center rounded-xl bg-[#235336] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1b412a] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

const authGhostClass =
  "flex h-11 w-full items-center justify-center rounded-xl border border-[#dce2d9] bg-white px-5 text-sm font-semibold text-[#142b1f] transition-colors hover:bg-[#f3f6f1] disabled:cursor-not-allowed disabled:opacity-60";

export function AuthGhostButton({
  children,
  className = "",
  href,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { href?: string }) {
  if (href) {
    return (
      <Link className={`${authGhostClass} ${className}`} href={href}>
        {children}
      </Link>
    );
  }

  return (
    <button className={`${authGhostClass} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function AuthTextField({
  id,
  label,
  name,
  type = "text",
  placeholder,
  autoComplete,
  required,
  defaultValue,
  readOnly,
  muted,
}: {
  id: string;
  label: string;
  name?: string;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  defaultValue?: string;
  readOnly?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="space-y-2">
      <label className="text-[13px] font-medium text-[var(--foreground-primary)]" htmlFor={id}>
        {label}
      </label>
      <input
        autoComplete={autoComplete}
        className={`h-11 w-full rounded-xl border border-[#dce2d9] px-3.5 text-sm text-[#142b1f] outline-none placeholder:text-[#7c8e83] transition-colors focus:border-[#235336] focus:ring-2 focus:ring-[#235336]/15 ${
          muted ? "bg-[#f0f4ee] text-[#3b5346]" : "bg-[#f6f7f4]/60 focus:bg-white"
        }`}
        defaultValue={defaultValue}
        id={id}
        name={name}
        placeholder={placeholder}
        readOnly={readOnly}
        required={required}
        type={type}
      />
    </div>
  );
}

export function AuthCheckbox({
  defaultChecked,
  id,
  label,
  name,
}: {
  defaultChecked?: boolean;
  id: string;
  label: string;
  name?: string;
}) {
  return (
    <label className="flex items-center gap-2.5 text-[13px] text-[var(--foreground-secondary)]" htmlFor={id}>
      <input
        className="h-[18px] w-[18px] border border-[var(--border-primary)] bg-[var(--surface-card)] accent-[var(--accent-primary)]"
        defaultChecked={defaultChecked}
        id={id}
        name={name}
        type="checkbox"
      />
      {label}
    </label>
  );
}

export function AuthCardFooter({ children }: { children: ReactNode }) {
  return <div className="space-y-3 text-[13px] leading-relaxed text-[var(--foreground-muted)]">{children}</div>;
}
