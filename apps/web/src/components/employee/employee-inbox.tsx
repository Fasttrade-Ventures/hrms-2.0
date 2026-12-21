"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  getNotificationText,
  getGroupIcon,
  getNotificationGroup,
  GROUPS,
} from "@/components/notifications/notification-content";
import { Check, CheckSquare, ChevronRight, CheckCircle2 } from "@/components/portal/product-icons";
import { orgLocalDateString } from "@/lib/datetime/org-timezone";
import { clockLabel, workDateLabel } from "@/lib/employee/time-display";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/notifications/actions";
import { resolveNotificationHref } from "@/lib/notifications/links";
import type { NotificationRow } from "@/lib/notifications/types";
import { DetailPage } from "./detail";
import { TimeDialog } from "./time-leave";

export function EmployeeInbox({
  notifications,
  tabCounts,
  page,
  pageSize,
  total,
  activeTab,
  unreadOnly,
  timeZone,
  today,
}: {
  notifications: NotificationRow[];
  tabCounts: Record<string, number>;
  page: number;
  pageSize: number;
  total: number;
  activeTab: string;
  unreadOnly: boolean;
  timeZone: string;
  today: string;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const count = tabCounts.all ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const url = (tab = activeTab, unread = unreadOnly, target = 1) =>
    `/employee/notifications?tab=${encodeURIComponent(tab)}${unread ? "&filter=unread" : ""}&page=${target}`;
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  const groups: Record<"Today" | "Yesterday" | "Earlier", NotificationRow[]> = {
    Today: [],
    Yesterday: [],
    Earlier: [],
  };
  for (const row of notifications) {
    const day = orgLocalDateString(new Date(row.createdAt), timeZone);
    groups[day === today ? "Today" : day === yesterday ? "Yesterday" : "Earlier"].push(row);
  }
  function read(id?: string, href?: string) {
    if (pending) return;
    setError("");
    start(async () => {
      try {
        if (id) await markNotificationReadAction(id);
        else await markAllNotificationsReadAction();
        setConfirm(false);
        if (href) router.push(href);
        else if (unreadOnly && page > 1 && (!id || total - 1 <= (page - 1) * pageSize))
          router.replace(url(activeTab, true, id ? page - 1 : 1));
      } catch {
        setError("Could not mark as read. Please try again.");
      }
    });
  }
  return (
    <DetailPage
      title="Notifications"
      subtitle={
        count ? `${count} unread notification${count === 1 ? "" : "s"}` : "You’re up to date."
      }
      action={
        count > 0 && (
          <button
            className="tl-outline"
            disabled={pending}
            onClick={() => {
              setError("");
              setConfirm(true);
            }}
          >
            <CheckSquare />
            Mark all as read
          </button>
        )
      }
    >
      <section className="tl-card tl-wide ed-inbox" aria-busy={pending}>
        <div className="tl-head flex-wrap mb-4">
          <h2>Inbox</h2>
          <div className="tl-actions flex-wrap">
            <nav className="ed-filter" aria-label="Notification status">
              <Link href={url(activeTab, false)} aria-current={!unreadOnly ? "page" : undefined}>
                All
              </Link>
              <Link href={url(activeTab, true)} aria-current={unreadOnly ? "page" : undefined}>
                Unread{count ? ` · ${count}` : ""}
              </Link>
            </nav>
            <label className="tl-filter">
              <select
                aria-label="Category"
                value={activeTab}
                onChange={(e) => router.push(url(e.target.value))}
              >
                {GROUPS.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {id === "all" ? "All categories" : label}
                    {tabCounts[id] ? ` (${tabCounts[id]} unread)` : ""}
                  </option>
                ))}
              </select>
              <ChevronRight className="rotate-90" />
            </label>
          </div>
        </div>
        {!confirm && error && (
          <p role="alert" className="tl-error">
            {error}
          </p>
        )}
        {!notifications.length && (
          <div className="tl-empty">
            <CheckCircle2 className="mx-auto mb-2 size-7" />
            {unreadOnly && !count ? "You’re all caught up." : "No matching notifications."}
          </div>
        )}
        {Object.entries(groups).map(
          ([label, rows]) =>
            rows.length > 0 && (
              <section key={label}>
                <h3>{label}</h3>
                {rows.map((row) => {
                  const unread = row.status === "pending";
                  const { title, message } = getNotificationText(row);
                  const href = resolveNotificationHref(row, "employee");
                  const date = new Date(row.createdAt);
                  const content = (
                    <>
                      <span className="wp-icon">{getGroupIcon(getNotificationGroup(row))}</span>
                      <span>
                        <b>{title}</b>
                        {unread && (
                          <span className="wp-dot">
                            <span className="sr-only">Unread</span>
                          </span>
                        )}
                        <small>{message}</small>
                      </span>
                      <time dateTime={row.createdAt}>
                        {label === "Today"
                          ? clockLabel(row.createdAt, timeZone)
                          : label === "Yesterday"
                            ? label
                            : workDateLabel(orgLocalDateString(date, timeZone), {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                      </time>
                      {href && <ChevronRight />}
                    </>
                  );
                  return (
                    <div key={row.id} className="ed-notification" data-unread={unread}>
                      {href ? (
                        <Link
                          prefetch={false}
                          className="ed-message"
                          href={href}
                          onClick={(e) => {
                            if (!unread || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                            e.preventDefault();
                            read(row.id, href);
                          }}
                        >
                          {content}
                        </Link>
                      ) : (
                        <div className="ed-message">{content}</div>
                      )}
                      {unread && (
                        <button
                          className="ed-read"
                          title="Mark read"
                          aria-label={`Mark read: ${title}`}
                          disabled={pending}
                          onClick={() => read(row.id)}
                        >
                          <Check />
                        </button>
                      )}
                    </div>
                  );
                })}
              </section>
            ),
        )}
        {(pages > 1 || page > 1) && (
          <nav aria-label="Notification pages" className="tl-actions ed-buttons">
            {page > 1 && (
              <Link
                className="tl-outline"
                href={url(activeTab, unreadOnly, Math.min(pages, page - 1))}
              >
                Previous
              </Link>
            )}
            <small>
              {page} / {pages}
            </small>
            {page < pages && (
              <Link className="tl-outline" href={url(activeTab, unreadOnly, page + 1)}>
                Next
              </Link>
            )}
          </nav>
        )}
      </section>
      {confirm && (
        <TimeDialog
          busy={pending}
          title="Mark all as read?"
          close={() => {
            setConfirm(false);
            setError("");
          }}
        >
          <p>
            This marks all in-app notifications for your account as read, including those outside
            this filter and page.
          </p>
          {error && (
            <p role="alert" className="tl-error">
              {error}
            </p>
          )}
          <div className="tl-actions ed-buttons">
            <button className="tl-outline" disabled={pending} onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button className="tl-primary" disabled={pending} onClick={() => read()}>
              {pending ? "Updating…" : "Mark all as read"}
            </button>
          </div>
        </TimeDialog>
      )}
    </DetailPage>
  );
}
