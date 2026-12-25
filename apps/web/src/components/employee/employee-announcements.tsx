"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, FileText, Megaphone } from "@/components/portal/product-icons";
import { markAnnouncementReadAction } from "@/lib/announcements/actions";
import type { toAnnouncementListItem } from "@/lib/announcements/queries";
import { workplaceDate, WorkplaceIcon, WorkplaceSearch } from "./workplace";

type Item = ReturnType<typeof toAnnouncementListItem>;

// Only mark a delivered page as read, never a prefetched server render.
export function AnnouncementRead({ id }: { id: string }) {
  const opened = useRef<string | null>(null);
  const [status, setStatus] = useState<"saving"|"read"|"failed">("saving");
  useEffect(() => {
    if (opened.current === id) return;
    opened.current = id;
    setStatus("saving");
    markAnnouncementReadAction(id).then(() => setStatus("read")).catch(() => setStatus("failed"));
  }, [id]);
  return status === "read" ? <span className="tl-status good">Read</span> : status === "failed" ? <small role="status">Could not save your read status. Reload to try again.</small> : null;
}

function Attachments({ item }: { item: Item }) {
  return item.hasAttachment ? (
    <small className="tl-row"><WorkplaceIcon name="clip" />{item.attachmentCount} attachment{item.attachmentCount === 1 ? "" : "s"}</small>
  ) : null;
}

const ANNOUNCEMENTS_PAGE_SIZE = 6;

export function EmployeeAnnouncements({ items }: { items: Item[] }) {
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(ANNOUNCEMENTS_PAGE_SIZE);
  const unread = items.filter(item => !item.isRead);
  const visible = (unreadOnly ? unread : items).filter(item =>
    `${item.title} ${item.excerpt}`.toLowerCase().includes(query.toLowerCase().trim()));
  const pinnedList = visible.filter(item => item.isPinned);
  const heroPinned = pinnedList.length === 1 ? pinnedList[0] : null;
  const stripPinned = pinnedList.length > 1 ? pinnedList : [];
  const rest = visible.filter(item => !item.isPinned);
  const shownRest = rest.slice(0, visibleCount);
  const hasMore = rest.length > visibleCount;

  function updateQuery(next: string) {
    setQuery(next);
    setVisibleCount(ANNOUNCEMENTS_PAGE_SIZE);
  }

  function toggleUnreadOnly(next: boolean) {
    setUnreadOnly(next);
    setVisibleCount(ANNOUNCEMENTS_PAGE_SIZE);
  }

  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div><h1>Announcements</h1><p>Company news and updates from HR.</p></div>
        <WorkplaceSearch label="Search announcements" query={query} change={updateQuery} />
      </div>
      {heroPinned && (
        <section className="tl-card tl-wide tl-clock wp-pinned">
          <div className="tl-row flex-wrap text-[13px]">
            <span className="wp-pin"><WorkplaceIcon name="pin" />Pinned</span>
            {workplaceDate(heroPinned.postedAt ?? heroPinned.displayFrom)}
            {!heroPinned.isRead && <><i className="wp-dot" />Unread</>}
          </div>
          <h2>{heroPinned.title}</h2>
          <p>{heroPinned.excerpt}</p>
          <div className="tl-actions mt-2 flex-wrap">
            <Link prefetch={false} className="tl-primary" href={`/employee/announcements/${heroPinned.id}`}>
              Read announcement <WorkplaceIcon name="forward" />
            </Link>
            <Attachments item={heroPinned} />
          </div>
        </section>
      )}
      {stripPinned.length > 0 && (
        <div className="tl-wide space-y-2">
          <p className="px-1 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Pinned notices</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {stripPinned.map(item => (
              <Link
                key={item.id}
                prefetch={false}
                className="tl-card flex flex-col justify-between gap-2 border-[#cfe0d4] bg-linear-to-br from-[#f4faf6] to-white !p-5 hover:border-[#235336]/50"
                href={`/employee/announcements/${item.id}`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="wp-pin !mr-0"><WorkplaceIcon name="pin" />Pinned</span>
                  <span className="text-[var(--muted)]">
                    {workplaceDate(item.postedAt ?? item.displayFrom)}
                    {!item.isRead && <><span className="sr-only"> Unread</span><i className="wp-dot" /></>}
                  </span>
                </div>
                <b className="text-base font-semibold tracking-tight text-[var(--ink)]">{item.title}</b>
                <p className="line-clamp-2 text-[13px] text-[var(--muted)]">{item.excerpt}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
      <section className="tl-card tl-wide !pb-3">
        <div className="tl-head mb-2 flex-wrap">
          <div className="flex items-baseline gap-2.5">
            <h2>Latest updates</h2>
            {rest.length > 0 && (
              <small>Showing {shownRest.length} of {rest.length}</small>
            )}
          </div>
          <div className="wp-switch">
            <button aria-pressed={!unreadOnly} onClick={() => toggleUnreadOnly(false)}>All ({items.length})</button>
            <button aria-pressed={unreadOnly} onClick={() => toggleUnreadOnly(true)}>Unread ({unread.length})</button>
          </div>
        </div>
        {shownRest.map(item => (
          <Link key={item.id} prefetch={false} className="wp-task wp-post" href={`/employee/announcements/${item.id}`}>
            <span className="wp-icon">{item.hasAttachment ? <FileText /> : <Megaphone />}</span>
            <span className="min-w-0 flex-1">
              <b>{item.title}{!item.isRead && <><span className="sr-only"> Unread</span><i className="wp-dot" /></>}</b>
              <span className="mt-1 line-clamp-2 text-[var(--muted)] md:line-clamp-1">{item.excerpt}</span>
            </span>
            <span className="wp-stamp">{workplaceDate(item.postedAt ?? item.displayFrom)}<Attachments item={item} /></span>
            <ChevronRight />
          </Link>
        ))}
        {!shownRest.length && <p className="tl-empty">{!items.length ? "Announcements from HR will appear here."
          : pinnedList.length ? "No other updates." : query ? "No matching announcements." : "You’re all caught up."}</p>}
        {rest.length > ANNOUNCEMENTS_PAGE_SIZE && (
          <div className="mt-3 flex justify-center border-t border-[var(--line)] pt-3">
            <button
              className="tl-outline text-xs"
              onClick={() => setVisibleCount(hasMore ? rest.length : ANNOUNCEMENTS_PAGE_SIZE)}
              type="button"
            >
              {hasMore ? `Show all ${rest.length} updates` : "Show less"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
