"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { DetailCard, DetailPage } from "@/components/employee/detail";
import { Check } from "@/components/portal/product-icons";
import { checkInAction } from "@/lib/performance/check-in-actions";
import type { CheckInData, CheckInTask } from "@/lib/performance/check-in-types";
import "./check-ins.css";

const portals = {
  employee: ["/employee/performance", "Track your progress and plan your next conversation."],
  manager: ["/manager/team-performance", "Review check-ins and follow up with your team."],
  hr: ["/hr/performance", "Manage check-ins across your organisation."],
} as const;

export function CheckInPage({
  data,
  children,
  action,
  completion = false,
}: {
  data: CheckInData;
  children: ReactNode;
  action?: ReactNode;
  completion?: boolean;
}) {
  const [base, subtitle] = portals[data.portal];
  return (
    <DetailPage
      title={data.portal === "manager" ? "Team Performance" : "Performance"}
      subtitle={subtitle}
      action={action}
    >
      <nav className="tl-wide ci-tabs" aria-label="Performance">
        <Link href={base}>Appraisals</Link>
        <Link href={`${base}?tab=check-ins`} aria-current={!completion ? "page" : undefined}>
          Check-ins
        </Link>
        {data.portal === "hr" && (
          <Link href={`${base}?tab=completion`} aria-current={completion ? "page" : undefined}>
            Completion
          </Link>
        )}
      </nav>
      {children}
    </DetailPage>
  );
}

export function checkInDate(value: string, year = true) {
  return new Date(value.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

export function TaskCard({ data }: { data: CheckInData }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const tasks = data.tasks.filter((task) => task.owner.id === data.viewer?.id);

  function toggle(task: CheckInTask) {
    setError("");
    start(async () => {
      try {
        const result = await checkInAction({ type: "toggleTask", id: task.id, done: !task.done });
        if (result.error) setError(result.error);
        else router.refresh();
      } catch {
        setError("Couldn’t update the action item. Please try again.");
      }
    });
  }

  return (
    <DetailCard title="Action items">
      {!tasks.length && <small>No action items assigned to you.</small>}
      {tasks.map((task) => (
        <button
          key={task.id}
          type="button"
          className="ci-line"
          aria-pressed={task.done}
          disabled={pending}
          onClick={() => toggle(task)}
        >
          <span className="ci-box">{task.done && <Check className="size-4" />}</span>
          <span>
            <b>{task.text}</b>
            <small>You · {task.done ? "Completed" : `Due ${checkInDate(task.due, false)}`}</small>
          </span>
        </button>
      ))}
      {error && (
        <p className="tl-error" role="alert">
          {error}
        </p>
      )}
    </DetailCard>
  );
}
