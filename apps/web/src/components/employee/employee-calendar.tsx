"use client";

import Link from "next/link";
import { useState } from "react";
import { calendarMonthBounds, isWeekendDate, type CalendarDayEvent } from "@hrms/domain";
import { Calendar, ChevronLeft, ChevronRight } from "@/components/portal/product-icons";
import { workDateLabel } from "@/lib/employee/time-display";
import { TimeDialog } from "./time-leave";
import { WorkplaceIcon } from "./workplace";
import "./employee-calendar.css";

const labels = { holiday: "Public holiday", approved: "Approved", pending: "Pending" };
function tone(event: CalendarDayEvent) {
  return event.kind === "holiday" ? "holiday" : event.status ?? "approved";
}

function Events({ rows, open, empty }: {
  rows: CalendarDayEvent[]; open: (date: string) => void; empty: string;
}) {
  if (!rows.length) return <p className="tl-empty">{empty}</p>;
  return rows.map(event => (
    <button className="wp-task" key={event.id} onClick={() => open(event.date)}>
      <time className="wp-date" dateTime={event.date}>{workDateLabel(event.date, { month: "short" })}<b>{Number(event.date.slice(8))}</b></time>
      <span><b>{event.title}</b><small data-tone={tone(event)}>{labels[tone(event)]} · {workDateLabel(event.date, { weekday: "long" })}</small></span>
      <ChevronRight />
    </button>
  ));
}

export function EmployeeCalendar({ events, today, year, month, weekendMode, list }: {
  events: CalendarDayEvent[]; today: string; year: number; month: number;
  weekendMode: Parameters<typeof isWeekendDate>[1]; list: boolean;
}) {
  const [agenda, setAgenda] = useState(list);
  const [day, setDay] = useState<string | null>(null);
  const { weeks } = calendarMonthBounds(year, month);
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const first = `${prefix}-01`;
  const past = prefix < today.slice(0, 7);
  const rows = events.filter(event => event.date.startsWith(prefix)).sort((a, b) => a.date.localeCompare(b.date));
  const selected = rows.filter(event => event.date === day);
  const hasLeave = selected.some(event => event.kind === "leave");
  function monthHref(delta: number | null) {
    const date = delta === null ? today : new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString();
    return `/employee/calendar?year=${date.slice(0, 4)}&month=${Number(date.slice(5, 7))}${agenda ? "&view=list" : ""}`;
  }

  return (
    <div className="time-leave workplace wp-calendar">
      <div className="tl-intro">
        <div><h1>Calendar</h1><p>Your leave and branch public holidays.</p></div>
        <div className="tl-actions">
          <button className="tl-outline" onClick={() => window.print()}><WorkplaceIcon name="print" />Print</button>
          <Link href="/employee/leave" className="tl-primary"><Calendar />Apply leave</Link>
        </div>
      </div>
      <section className="tl-card self-start">
        <div className="tl-head">
          <div className="tl-row">
            <Link className="wp-arrow" aria-label="Previous month" href={monthHref(-1)}><ChevronLeft /></Link>
            <h2>{workDateLabel(first, { month: "long", year: "numeric" })}</h2>
            <Link className="wp-arrow" aria-label="Next month" href={monthHref(1)}><ChevronRight /></Link>
          </div>
          <Link href={monthHref(null)} className="tl-outline">Today</Link>
        </div>
        <div className="tl-head my-4 flex-wrap">
          <div className="wp-switch">
            <button aria-pressed={!agenda} onClick={() => setAgenda(false)}>Month</button>
            <button aria-pressed={agenda} onClick={() => setAgenda(true)}>List</button>
          </div>
          <div className="wp-key">
            <small data-tone="approved">Approved</small>
            <small data-tone="pending">Pending</small>
            <small data-tone="holiday">Public holiday</small>
          </div>
        </div>
        {agenda && <div className="wp-agenda"><Events rows={rows} open={setDay} empty="No events this month." /></div>}
        <div className="wp-grid" data-list={agenda}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(label => <small key={label}>{label}</small>)}
          {weeks.flat().map(date => {
            const entries = rows.filter(event => event.date === date);
            const names = entries.map(event => `${event.title}, ${labels[tone(event)]}`);
            return (
              <button key={date} disabled={!date.startsWith(prefix)} aria-current={date === today ? "date" : undefined}
                aria-label={[workDateLabel(date, { dateStyle: "full" }), ...names].join(", ")}
                data-weekend={isWeekendDate(date, weekendMode)} onClick={() => setDay(date)}>
                <b>{Number(date.slice(8))}</b>
                {entries.map(event => <span key={event.id} data-tone={tone(event)}>{event.title}</span>)}
              </button>
            );
          })}
        </div>
      </section>
      <div className="tl-rail">
        <section className="tl-card !pb-2">
          <div className="tl-head mb-2">
            <h2>{past ? "This month" : "Coming up"}</h2>
            <small>{workDateLabel(first, { month: "short", year: "numeric" })}</small>
          </div>
          <Events rows={past ? rows : rows.filter(event => event.date >= today)} open={setDay} empty="No upcoming events this month." />
        </section>
        <section className="tl-card flex items-start gap-3">
          <Calendar className="mt-1 size-[18px] text-[var(--green)]" />
          <div><h2 className="!text-sm">Planning time off?</h2>
            <p className="mt-1 leading-relaxed text-[var(--muted)]">Select a date to see what’s on that day or start a leave request.</p>
          </div>
        </section>
      </div>
      {day && <TimeDialog title={workDateLabel(day, { dateStyle: "full" })} close={() => setDay(null)}>
        {!selected.length && <p>No events on this day.</p>}
        {selected.map(event => (
          <div key={event.id}>
            <p className="font-medium">{event.title}</p>
            <small data-tone={tone(event)}>{labels[tone(event)]}</small>
            {event.kind === "leave" && <Link className="tl-link mt-3" href={`/employee/leave/${event.sourceId}`}>View or cancel request <ChevronRight /></Link>}
          </div>
        ))}
        {hasLeave ? <p>You already have a leave request for this date.</p> :
          <Link className="tl-primary" href={`/employee/leave?startDate=${day}&endDate=${day}`}>Apply leave</Link>}
      </TimeDialog>}
    </div>
  );
}
