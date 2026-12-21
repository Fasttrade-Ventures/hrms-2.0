"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "@/components/portal/product-icons";
import { clockLabel, durationLabel, workDateLabel } from "@/lib/employee/time-display";
import { HistoryFilter, Status, TimeDialog } from "./time-leave";

export type AttendanceDay = {
  date: string;
  start: string | null;
  end: string | null;
  seconds: number;
  auto?: boolean;
  status: string;
  coordinates: string | null;
  office: boolean;
};

export function LocationPin() {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" />
    </svg>
  );
}

export function AttendanceHistory({ rows, timeZone, timesheet = false, selected, onSelect }: {
  rows: AttendanceDay[]; timeZone: string; timesheet?: boolean;
  selected?: AttendanceDay | null; onSelect?: (day: AttendanceDay | null) => void;
}) {
  const [filter, setFilter] = useState("");
  const [local, setLocal] = useState<AttendanceDay | null>(null);
  const detail = selected === undefined ? local : selected;
  const setDetail = onSelect ?? setLocal;
  const visible = rows.filter(row => !filter || row.status === filter);
  const total = (row: AttendanceDay) => row.end ? durationLabel(row.seconds) : row.start ? "Open" : "—";
  return (
    <section className={`tl-card tl-history tl-wide ${timesheet ? "tl-daily" : "tl-attendance"}`}>
      <div className="tl-head">
        <h2>{timesheet ? "Daily records" : "Recent attendance"}</h2>
        <HistoryFilter values={rows.map(row => row.status)} value={filter} onChange={setFilter} />
      </div>
      <div className="tl-labels">
        <span>Date</span><span>Clock in</span><span>Clock out</span><span>Total time</span><span>Status</span>{!timesheet && <span>Location</span>}
      </div>
      {visible.map(row => (
        <button key={row.date} type="button" className="tl-record" onClick={() => setDetail(row)}>
          <span><b>{workDateLabel(row.date)}</b>
            <small className="tl-shortdate ml-1.5">{workDateLabel(row.date, { weekday: "short" })}</small>
            <small className="tl-phone">{clockLabel(row.start, timeZone)} – {clockLabel(row.end, timeZone)} · {total(row)}</small>
          </span>
          <span className="tl-desktop">{clockLabel(row.start, timeZone)}</span>
          <span className="tl-desktop">{clockLabel(row.end, timeZone)}
            {row.auto && <span className="ml-1 rounded bg-amber-50 px-1 py-0.5 text-[10px] text-amber-800">Auto</span>}
          </span>
          <span className="tl-desktop">{total(row)}</span>
          <Status value={row.status} />
          {!timesheet && <span className="tl-row tl-desktop">{row.coordinates ? <><LocationPin />{row.office ? "Office" : "GPS"}</> : "—"}</span>}
          <ChevronRight />
        </button>
      ))}
      {!visible.length && <p className="tl-empty">No attendance records yet.</p>}
      {detail && <TimeDialog title={workDateLabel(detail.date, { dateStyle: "full" })} close={() => setDetail(null)}>
        <Status value={detail.status} />
        <p>{clockLabel(detail.start, timeZone)} – {clockLabel(detail.end, timeZone)} · {total(detail)}</p>
        {detail.auto && <p>Includes an automatic clock-out.</p>}
        {detail.coordinates && <p className="tl-row"><LocationPin />{detail.coordinates}</p>}
        <Link href={`/employee/manual-attendance?date=${detail.date}`} className="tl-outline">Correct attendance</Link>
      </TimeDialog>}
    </section>
  );
}
