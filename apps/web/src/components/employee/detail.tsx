import Link from "next/link";
import type { ReactNode } from "react";
import { WorkplaceIcon } from "./workplace";
import "./detail.css";

export function DetailPage({
  children,
  title,
  subtitle,
  back,
  action,
}: {
  children: ReactNode;
  title: string;
  subtitle?: ReactNode;
  back?: [string, string];
  action?: ReactNode;
}) {
  return (
    <div className="time-leave workplace emp-detail">
      {back && (
        <Link className="tl-link tl-wide w-fit" href={back[1]}>
          <WorkplaceIcon name="back" />
          {back[0]}
        </Link>
      )}
      <div className="tl-wide ed-heading">
        <div className="min-w-0">
          <h1>{title}</h1>
          {subtitle && <div className="ed-sub">{subtitle}</div>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

export function DetailCard({
  title,
  children,
  icon,
  highlight = false,
}: {
  title?: string;
  children: ReactNode;
  icon?: ReactNode;
  highlight?: boolean;
}) {
  return (
    <section className={highlight ? "tl-card wp-progress ed-focus" : "tl-card"}>
      {title && (
        <div className="tl-head ed-title">
          <h2>{title}</h2>
          {icon && <span className="wp-icon">{icon}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ed-fact">
      <span>{label}</span>
      <b>{children ?? "—"}</b>
    </div>
  );
}

export function DetailMetric({
  label,
  icon,
  value,
  children,
}: {
  label: string;
  icon: ReactNode;
  value: ReactNode;
  children?: ReactNode;
}) {
  return (
    <DetailCard highlight>
      <div className="tl-row">
        <span className="wp-icon">{icon}</span>
        <b>{label}</b>
      </div>
      <div className="ed-metric">{value}</div>
      {children}
    </DetailCard>
  );
}
