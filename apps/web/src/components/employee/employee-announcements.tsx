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

export function EmployeeAnnouncements({ items }: { items: Item[] }) {
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const unread = items.filter(item => !item.isRead);
  const visible = (unreadOnly ? unread : items).filter(item =>
    `${item.title} ${item.excerpt}`.toLowerCase().includes(query.toLowerCase().trim()));
  const pinned = visible.find(item => item.isPinned);
  const rest = visible.filter(item => item !== pinned);

  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div><h1>Announcements</h1><p>Company news and updates from HR.</p></div>
        <WorkplaceSearch label="Search announcements" query={query} change={setQuery} />
      </div>
      {pinned && (
        <section className="tl-card tl-wide tl-clock wp-pinned">
          <div className="tl-row flex-wrap text-[13px]">
            <span className="wp-pin"><WorkplaceIcon name="pin" />Pinned</span>
            {workplaceDate(pinned.postedAt ?? pinned.displayFrom)}
            {!pinned.isRead && <><i className="wp-dot" />Unread</>}
          </div>
          <h2>{pinned.title}</h2>
          <p>{pinned.excerpt}</p>
          <div className="tl-actions mt-2 flex-wrap">
            <Link prefetch={false} className="tl-primary" href={`/employee/announcements/${pinned.id}`}>
              Read announcement <WorkplaceIcon name="forward" />
            </Link>
            <Attachments item={pinned} />
          </div>
        </section>
      )}
      <section className="tl-card tl-wide !pb-2">
        <div className="tl-head mb-2 flex-wrap">
          <h2>Latest updates</h2>
          <div className="wp-switch">
            <button aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>All</button>
            <button aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>Unread ({unread.length})</button>
          </div>
        </div>
        {rest.map(item => (
          <Link key={item.id} prefetch={false} className="wp-task wp-post" href={`/employee/announcements/${item.id}`}>
            <span className="wp-icon">{item.isPinned ? <WorkplaceIcon name="pin" /> : item.hasAttachment ? <FileText /> : <Megaphone />}</span>
            <span className="min-w-0 flex-1">
              <b>{item.isPinned && "Pinned · "}{item.title}{!item.isRead && <><span className="sr-only"> Unread</span><i className="wp-dot" /></>}</b>
              <span className="mt-1 line-clamp-2 text-[var(--muted)] md:line-clamp-1">{item.excerpt}</span>
            </span>
            <span className="wp-stamp">{workplaceDate(item.postedAt ?? item.displayFrom)}<Attachments item={item} /></span>
            <ChevronRight />
          </Link>
        ))}
        {!rest.length && <p className="tl-empty">{!items.length ? "Announcements from HR will appear here."
          : pinned ? "No other updates." : query ? "No matching announcements." : "You’re all caught up."}</p>}
      </section>
    </div>
  );
}
