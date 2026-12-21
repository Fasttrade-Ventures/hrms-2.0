"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, CheckCircle, ChevronRight } from "./workplace";
import { HistoryFilter } from "./time-leave";
import { WorkplaceSearch } from "./workplace";

export type LibraryItem = {
  id: string;
  title: string;
  category?: string;
  reference: string;
  detail: string;
  statuses: string[];
  icon: typeof ChevronRight;
  href?: string;
};

function Badge({ status }: { status: string }) {
  return (
    <span className={`tl-status ${status === "Acknowledged" ? "good" : "waiting"}`}>{status}</span>
  );
}

type Props = {
  title: string;
  description: string;
  library: string;
  columns: string[];
  searchLabel: string;
  empty: string;
  items: LibraryItem[];
  focus?: LibraryItem;
  prompt: string;
  action: string;
  open?: (id: string) => void;
  dialog?: ReactNode;
  children: ReactNode;
};

export function WorkplaceLibrary({
  title,
  description,
  library,
  columns,
  searchLabel,
  empty,
  items,
  focus,
  prompt,
  action,
  open,
  dialog,
  children,
}: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const visible = items.filter(
    (item) =>
      (!filter || item.statuses.includes(filter)) &&
      [item.title, item.category, item.reference, item.detail]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const next = (
    <>
      {action}
      <ArrowRight />
    </>
  );
  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>
      {!items.length ? (
        <section className="tl-card tl-wide tl-empty">{empty}</section>
      ) : (
        <>
          <section className="tl-card wp-progress wp-focus">
            {focus ? (
              <>
                <div className="tl-row">
                  <Badge status={focus.statuses[0]!} />
                  <small>{focus.reference}</small>
                </div>
                <h2>{focus.title}</h2>
                <p>{prompt}</p>
                {focus.href ? (
                  <Link className="tl-primary" href={focus.href}>
                    {next}
                  </Link>
                ) : (
                  <button className="tl-primary" onClick={() => open?.(focus.id)}>
                    {next}
                  </button>
                )}
              </>
            ) : (
              <>
                <CheckCircle />
                <h2>All caught up</h2>
                <p>No acknowledgements needed.</p>
              </>
            )}
          </section>
          <section className="tl-card wp-summary">{children}</section>
          <section className="tl-card tl-wide tl-history wp-library">
            <div className="tl-head flex-wrap">
              <h2>{library}</h2>
              <div className="tl-actions">
                <WorkplaceSearch label={searchLabel} query={query} change={setQuery} />
                <HistoryFilter
                  values={items.flatMap((item) => item.statuses)}
                  value={filter}
                  onChange={setFilter}
                />
              </div>
            </div>
            <div className="tl-labels">
              {columns.map((column) => (
                <span key={column}>{column}</span>
              ))}
            </div>
            {visible.map((item) => {
              const body = (
                <>
                  <span className="tl-row">
                    <span className="wp-icon">
                      <item.icon />
                    </span>
                    <span>
                      <b>{item.title}</b>
                      {item.category && <small className="block">{item.category}</small>}
                      <small className="tl-phone">{item.reference}</small>
                    </span>
                  </span>
                  <span className="tl-desktop">{item.reference}</span>
                  <span className="tl-desktop">{item.detail}</span>
                  <span className="grid gap-1">
                    {item.statuses.map((status) => (
                      <Badge key={status} status={status} />
                    ))}
                  </span>
                  <ChevronRight />
                </>
              );
              return item.href ? (
                <Link className="tl-record" key={item.id} href={item.href}>
                  {body}
                </Link>
              ) : (
                <button className="tl-record" key={item.id} onClick={() => open?.(item.id)}>
                  {body}
                </button>
              );
            })}
            {!visible.length && (
              <p className="tl-empty">No matches. Try another search or status.</p>
            )}
          </section>
        </>
      )}
      {dialog}
    </div>
  );
}
