"use client";

import Link from "next/link";
import { useState } from "react";
import { Calendar, ChevronRight, Clock } from "@/components/portal/product-icons";
import { workDateLabel } from "@/lib/employee/time-display";
import { TimeDialog } from "./time-leave";

type Day = {
  date: string;
  scheduled: boolean;
  holiday: boolean;
  name: string;
  hours: string | null;
  notes: string;
};

function dayName(date: string) {
  return workDateLabel(date, { weekday: "short" });
}

function ShiftIcon({ day }: { day: Day }) {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {day.holiday ? <path d="m3 21 4-13 9 9-13 4Zm9-12 3-3m0 6 5-2m-9-6 1-2m7 12 2 1M6 14l4 4M18 4h2" />
        : day.scheduled ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>
        : <path d="M3 9h14v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM17 9h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2" />}
    </svg>
  );
}

export function ScheduleView({ days, today }: { days: Day[]; today: string }) {
  const [week, setWeek] = useState(0);
  const [selected, setSelected] = useState(today);
  const [details, setDetails] = useState<Day | null>(null);
  const roster = days.slice(week * 7, week * 7 + 7);
  const first = roster[0]!;
  const last = roster[6]!;
  const active = roster.find(day => day.date === selected) ?? first;
  const shifts = roster.filter(day => day.scheduled).length;
  const sameMonth = first.date.slice(0, 7) === last.date.slice(0, 7);
  const start = sameMonth ? Number(first.date.slice(8)) : workDateLabel(first.date);
  const range = `${start} – ${workDateLabel(last.date)}`;
  const fullRange = sameMonth
    ? `${start} – ${workDateLabel(last.date, { day: "numeric", month: "long", year: "numeric" })}`
    : `${workDateLabel(first.date, { day: "numeric", month: "short", year: first.date.slice(0, 4) !== last.date.slice(0, 4) ? "numeric" : undefined })} – ${workDateLabel(last.date, { dateStyle: "medium" })}`;

  return (
    <div className="time-leave">
      <div className="tl-intro">
        <div><h1>My schedule</h1><p>Your shifts and days off for the next two weeks.</p></div>
        <div className="flex rounded-xl bg-[#e9ede7] p-1">
          {["This week", "Next week"].map((name, i) => (
            <button key={name} type="button" aria-pressed={week === i}
              className="min-h-9 flex-1 rounded-lg px-4 font-medium whitespace-nowrap text-[var(--muted)] hover:text-[var(--green)] aria-pressed:bg-white aria-pressed:text-[var(--green)] aria-pressed:shadow-sm"
              onClick={() => { setWeek(i); setSelected(i ? days[7]!.date : today); }}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <section className="tl-card tl-wide overflow-hidden !p-0">
        <div className="tl-head px-3.5 py-4 sm:px-6 sm:py-5">
          <h2>{fullRange}</h2>
          <small className="max-sm:!text-[11px]">{shifts} {shifts === 1 ? "shift" : "shifts"} · {7 - shifts} {shifts === 6 ? "day" : "days"} off</small>
        </div>
        <div className="grid grid-cols-7 gap-1 px-3 pb-4 sm:gap-2 sm:px-6 sm:pb-6">
          {roster.map(day => (
            <button key={day.date} type="button" aria-pressed={day.date === active.date}
              aria-label={`${workDateLabel(day.date)}, ${day.name}`}
              onClick={() => setSelected(day.date)}
              className={`flex min-h-[73px] flex-col items-center justify-center gap-1 rounded-lg border text-[11px] font-medium hover:border-[#608e66] aria-pressed:border-[var(--green)] aria-pressed:bg-[var(--green)] aria-pressed:text-white sm:min-h-[100px] sm:rounded-xl sm:text-[13px] ${day.holiday ? "border-[#f9ecd4] bg-[#fff7ea]" : "border-[#eef1ec] bg-[#f6f8f5]"}`}>
              {dayName(day.date)}
              <span className="text-lg font-semibold tracking-tight sm:text-2xl">{Number(day.date.slice(8))}</span>
              <span className={`h-1 w-3 rounded-full sm:w-6 ${day === active ? "bg-[#c4e3bd]" : day.holiday ? "bg-[#ce9439]" : day.scheduled ? "bg-[#7ba887]" : "bg-[#cdd5ce]"}`} />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-[#e2ebdf] bg-[#eff5ed] p-4 sm:gap-4 sm:px-6 sm:py-5">
          <span className="hidden size-12 place-items-center rounded-xl border border-[#dbe9da] bg-white text-[var(--green)] sm:grid"><ShiftIcon day={active} /></span>
          <div className="min-w-0 flex-1 wrap-anywhere" aria-live="polite">
            <p className="font-semibold sm:text-base">{active.date === today ? "Today" : workDateLabel(active.date, { weekday: "long" })} · {active.name}</p>
            <small>{[active.hours, active.notes].filter(Boolean).join(" · ") || (active.scheduled ? "Hours not set" : "No shift scheduled")}</small>
          </div>
          {active.date === today ? (
            <Link className="tl-outline" href="/employee/attendance"><Clock className="hidden sm:block" />Attendance</Link>
          ) : active.scheduled && (
            <Link className="tl-outline" href={`/employee/leave?startDate=${active.date}`}><Calendar className="hidden sm:block" />Apply leave</Link>
          )}
        </div>
      </section>
      <section className="tl-card tl-wide tl-history tl-roster">
        <div className="tl-head"><h2>Weekly roster</h2><small>{range}</small></div>
        <div className="tl-labels"><span>Date</span><span>Shift</span><span>Working hours</span><span>Notes</span></div>
        {roster.map(day => (
          <button key={day.date} type="button" className="tl-record md:!min-h-[59px]" onClick={() => setDetails(day)}>
            <span><b>{dayName(day.date)}, {workDateLabel(day.date)}</b>
              {day.date === today && <span className="ml-2 rounded bg-[#e7f3e6] px-1.5 py-0.5 text-[11px] font-medium text-[var(--green)]">Today</span>}
              <small className="tl-phone">{day.hours || day.notes || (day.scheduled ? "Hours not set" : "No shift")}</small>
            </span>
            <span className={`tl-row max-sm:text-xs ${day.holiday ? "[&_svg]:text-amber-700" : day.scheduled ? "[&_svg]:text-[#3b7d50]" : ""}`}><ShiftIcon day={day} />{day.name}</span>
            <span className="tl-desktop">{day.hours ?? "—"}</span>
            <small className="tl-desktop">{day.notes || "—"}</small>
            <ChevronRight />
          </button>
        ))}
      </section>
      {details && <TimeDialog title={workDateLabel(details.date, { dateStyle: "full" })} close={() => setDetails(null)}>
        <p>{details.name}{details.hours && ` · ${details.hours}`}</p>
        {details.notes && <p>{details.notes}</p>}
        {details.scheduled && <Link className="tl-outline" href={`/employee/leave?startDate=${details.date}`}>Apply leave</Link>}
      </TimeDialog>}
    </div>
  );
}
