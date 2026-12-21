"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight, FileText } from "@/components/portal/product-icons";
import { durationLabel, workDateLabel } from "@/lib/employee/time-display";
import { AttendanceHistory, type AttendanceDay } from "./attendance-history";

function move(date: string, days: number) {
  return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
}
export function TimesheetView({
  today,
  timeZone,
  rows,
}: {
  today: string;
  timeZone: string;
  rows: AttendanceDay[];
}) {
  const [offset, setOffset] = useState(0);
  const [weekly, setWeekly] = useState(true);
  const [selected, setSelected] = useState<AttendanceDay | null>(null);
  const monday = move(today, -((new Date(today).getUTCDay() + 6) % 7) + offset * 7);
  const start = weekly ? monday : move(today, -29);
  const end = weekly ? move(start, 6) : today;
  const visible = rows.filter((row) => row.date >= start && row.date <= end);
  const total = visible.reduce((sum, row) => sum + row.seconds, 0);
  const late = visible.filter((row) => row.status === "late").length;
  const max = Math.max(36000, ...visible.map((r) => r.seconds));
  return (
    <div className="time-leave">
      <div className="tl-intro">
        <div>
          <h1>Timesheet</h1>
          <p>Check your hours and request corrections.</p>
        </div>
        <div className="tl-actions">
          <Link className="tl-outline" href="/employee/manual-attendance">
            <FileText />
            Correct attendance
          </Link>
        </div>
      </div>
      <section className="tl-card tl-wide tl-calendar">
        <div className="tl-head flex-wrap">
          <div className="tl-actions">
            {weekly && (
              <button
                aria-label="Previous week"
                disabled={start <= (rows.at(-1)?.date ?? today)}
                onClick={() => setOffset(offset - 1)}
              >
                <ChevronRight className="rotate-180" />
              </button>
            )}
            <h2>
              {workDateLabel(start)} – {workDateLabel(end, { dateStyle: "medium" })}
            </h2>
            {weekly && (
              <button
                aria-label="Next week"
                disabled={offset === 0}
                onClick={() => setOffset(offset + 1)}
              >
                <ChevronRight />
              </button>
            )}
          </div>
          <div className="flex rounded-xl bg-[#edf1eb] p-1 max-md:w-full">
            {["Week", "Last 30 days"].map((name, i) => (
              <button
                className="flex-1 whitespace-nowrap px-4 py-2 font-medium aria-pressed:bg-white aria-pressed:shadow-sm"
                aria-pressed={weekly === (i === 0)}
                key={name}
                onClick={() => setWeekly(i === 0)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-6 grid items-center gap-4 md:grid-cols-[1fr_2.2fr]">
          <div>
            <small>Time worked · completed sessions</small>
            <p className="my-1 text-4xl font-semibold tracking-tight">{durationLabel(total)}</p>
            <small>
              {visible.length} {visible.length === 1 ? "day" : "days"} recorded · {late} late{" "}
              {late === 1 ? "arrival" : "arrivals"}
            </small>
          </div>
          {weekly ? (
            <div className="grid grid-cols-7">
              {Array.from({ length: 7 }, (_, i) => {
                const date = move(start, i),
                  row = visible.find((r) => r.date === date);
                return (
                  <button
                    key={date}
                    className="gap-1 py-2 text-xs disabled:opacity-100!"
                    disabled={!row}
                    aria-label={`${workDateLabel(date)} · ${row ? durationLabel(row.seconds) : "No record"}`}
                    onClick={() => row && setSelected(row)}
                  >
                    <span className="text-[10px] md:text-xs">
                      {row ? durationLabel(row.seconds) : "—"}
                    </span>
                    <span className="flex h-[72px] w-1/2 items-end rounded-md bg-[#edf2eb]">
                      <span
                        className="w-full rounded-md bg-[#308460]"
                        style={{ height: `${(100 * (row?.seconds ?? 0)) / max}%` }}
                      />
                    </span>
                    <b>{workDateLabel(date, { weekday: "short" })}</b>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="tl-calc">
              Average per recorded day{" "}
              <strong>{visible.length ? durationLabel(total / visible.length) : "—"}</strong>
            </p>
          )}
        </div>
      </section>
      <AttendanceHistory
        key={start + end}
        rows={visible}
        timeZone={timeZone}
        timesheet
        selected={selected}
        onSelect={setSelected}
      />
    </div>
  );
}
