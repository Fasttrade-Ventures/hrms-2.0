"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PortalIcon } from "@/components/portal/portal-icons";
import { Search, X } from "@/components/portal/product-icons";
import type { PortalNavSection } from "@/lib/portal-nav";

export function EmployeePageSearch({ sections }: { sections: PortalNavSection[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");

  function openSearch() {
    dialog.current?.showModal();
    input.current?.focus();
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  const flatItems = sections.flatMap((section) =>
    section.items.flatMap((item) =>
      item.children?.length
        ? [item, ...item.children.map((child) => ({ ...child, label: `${item.label} · ${child.label}` }))]
        : [item],
    ),
  );
  const seenHrefs = new Set<string>();
  const uniqueItems = flatItems.filter((item) => {
    if (seenHrefs.has(item.href)) return false;
    seenHrefs.add(item.href);
    return true;
  });

  const matches = uniqueItems.filter((item) =>
    `${item.label} ${item.href.split("/").pop()}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <>
      <button
        aria-label="Search pages"
        className="flex size-10 items-center justify-center gap-2 rounded-lg border-[var(--border-primary)] text-[var(--foreground-muted)] hover:bg-[var(--surface-muted)] xl:h-9 xl:w-56 xl:justify-start xl:border xl:px-3"
        onClick={openSearch}
        type="button"
      >
        <Search className="size-[18px]" />
        <span className="hidden text-[13px] xl:block">Search pages</span>
        <kbd className="ml-auto hidden rounded border border-[var(--border-primary)] px-1 text-xs xl:block">⌘ K</kbd>
      </button>
      <dialog
        aria-label="Search portal pages"
        className="m-auto w-[min(92%,28rem)] rounded-2xl bg-white p-4 text-[var(--foreground-primary)] shadow-xl backdrop:bg-black/35"
        ref={dialog}
        onClose={() => setQuery("")}
      >
        <div className="flex items-center gap-2">
          <input
            ref={input}
            type="search"
            value={query}
            aria-label="Find a page"
            placeholder="Find a page"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                dialog.current?.close();
              }
            }}
            className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--border-primary)] px-3"
          />
          <button aria-label="Close search" type="button" className="grid size-11 place-items-center" onClick={() => dialog.current?.close()}>
            <X className="size-5" />
          </button>
        </div>
        <div className="mt-2 max-h-[55dvh] overflow-y-auto">
          {matches.map((item) => (
            <Link
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm hover:bg-[var(--surface-muted)] focus-visible:bg-[var(--surface-accent-soft)]"
              href={item.href}
              key={item.href}
              onClick={() => dialog.current?.close()}
              prefetch={false}
            >
              <PortalIcon name={item.icon} /> {item.label}
            </Link>
          ))}
          {!matches.length && <p className="p-3 text-sm">No matching pages.</p>}
        </div>
      </dialog>
    </>
  );
}
