"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { DetailCard, DetailPage } from "@/components/employee/detail";
import { learningAction } from "@/lib/learning/actions";
import type { LearningCommand, LearningResult } from "@/lib/learning/types";
import "./learning.css";

export function LearningPage({
  title,
  subtitle,
  tabs,
  current,
  action,
  notice,
  children,
}: {
  title: string;
  subtitle: string;
  tabs: [label: string, href: string][];
  current: string;
  action?: ReactNode;
  notice?: string;
  children: ReactNode;
}) {
  return (
    <DetailPage title={title} subtitle={subtitle} action={action}>
      {tabs.length > 0 && (
        <nav className="tl-wide lr-tabs" aria-label={title}>
          {tabs.map(([label, href]) => (
            <Link key={label} href={href} aria-current={label === current ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
      )}
      {notice && (
        <div className="tl-wide tl-calc" role="status">
          {notice}
        </div>
      )}
      {children}
    </DetailPage>
  );
}

const dates = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export const learningDate = (value: string) =>
  dates.format(new Date(value.slice(0, 10) + "T00:00:00Z"));

export function Chip({ status, label }: { status: string; label?: string }) {
  return (
    <span className="lr-chip" data-status={status}>
      {label ?? status}
    </span>
  );
}

export function MandatoryTag({ mandatory }: { mandatory: boolean }) {
  return (
    <span className="lr-tag" data-mandatory={mandatory || undefined}>
      {mandatory ? "Mandatory" : "Optional"}
    </span>
  );
}

export function Meter({ done, total }: { done: number; total: number }) {
  const percent = total ? Math.round((100 * Math.min(done, total)) / total) : 0;
  return (
    <span
      className="lr-meter"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={`${done} of ${total} lessons complete`}
    >
      <span style={{ width: `${percent}%` }} />
    </span>
  );
}

export function Tip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DetailCard>
      <div className="lr-tip">
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />
          <path d="m8.5 12 2.5 2.5 4.5-5" />
        </svg>
        <div>
          <b>{title}</b>
          <p>{children}</p>
        </div>
      </div>
    </DetailCard>
  );
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

/** Runs a learning command, refreshing server data after any successful write. */
export function useLearningAction() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function run(command: LearningCommand, then?: (result: LearningResult) => void) {
    setError("");
    setNotice("");
    start(async () => {
      try {
        const result = await learningAction(command);
        if (result.error) return setError(result.error);
        if (result.success) setNotice(result.success);
        then?.(result);
        if (command.type !== "check") router.refresh();
      } catch {
        setError("Could not save this change. Please try again.");
      }
    });
  }

  return { busy, error, notice, run, setError, setNotice };
}
