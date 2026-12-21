"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { requestDay } from "@/app/(employee)/employee/request-day";
import type { EmployeeActionState } from "@/app/(employee)/employee/actions";
import { ChevronRight, Clock, FileText } from "@/components/portal/product-icons";
import { isWorkDate, shiftTime, workDateLabel } from "@/lib/employee/time-display";
import { HistoryFilter, ReviewedRequest, Status, TimeDialog } from "./time-leave";

const pages = {
  "manual-attendance": {
    title: "Manual attendance",
    sub: "Correct a missing or incorrect clock entry.",
    link: "timesheet",
    label: "Timesheet",
    form: "correction",
    submit: "Submit request",
    history: "My corrections",
    columns: ["Clock in", "Clock out"],
    tip: "Only change what’s wrong",
    help: "If you missed one entry, select just that time. Your other recorded time stays unchanged.",
  },
  "report-late": {
    title: "Report late",
    sub: "Let your manager know when you arrived.",
    link: "attendance",
    label: "Attendance",
    form: "late report",
    submit: "Submit report",
    history: "My late reports",
    columns: ["Arrival time"],
    tip: "Remember to clock in",
    help: "A late report explains your arrival. It doesn’t create a clock-in record or change your attendance.",
  },
  "replacement-credit": {
    title: "Replacement credit",
    sub: "Claim time off for working on a rest day or public holiday.",
    link: "leave",
    label: "Apply leave",
    form: "credit claim",
    submit: "Submit Credit Claim",
    history: "Claim history",
    columns: ["Credit", "Usage"],
    tip: "Using your credit",
    help: "Once approved, choose Replacement when applying for leave. Pending claims aren’t included in your available balance.",
  },
} as const;
type Row = { id: string; date: string; note?: string | null; values: string[]; status: string };
type Day = Awaited<ReturnType<typeof requestDay>>;
type Props = {
  kind: keyof typeof pages;
  initial: Day;
  rows: Row[];
  action: (state: EmployeeActionState, data: FormData) => Promise<EmployeeActionState>;
  stats?: { available: number; pending: number; approvedYtd: number; rejected: number };
};
function days(n: number) {
  return `${n} ${n === 1 ? "day" : "days"}`;
}
function difference(start: string, end: string, arrival: string) {
  const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
  const delta = minutes(arrival) - minutes(start) + (start > end && arrival <= end ? 1440 : 0);
  return delta > 0
    ? `${delta} minute${delta === 1 ? "" : "s"} after shift start`
    : "At or before shift start";
}
function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="tl-head border-b border-black/10 py-3 last:border-0">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}
function correction(day: Day) {
  return {
    mode: day.start && !day.end ? 1 : day.start || day.end ? 0 : 2,
    start: day.start ?? "",
    end: day.end ?? "",
  };
}
export function TimeRequestView({ kind, initial, rows, action, stats }: Props) {
  const config = pages[kind],
    manual = kind === "manual-attendance",
    late = kind === "report-late",
    credit = kind === "replacement-credit";
  const [date, setDate] = useState(initial.date);
  const [day, setDay] = useState<Day | null>(initial);
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  const [edit, setEdit] = useState(() => correction(initial));
  const [arrival, setArrival] = useState("");
  const [amount, setAmount] = useState("1");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const visible = rows.filter((row) => !filter || filter === row.status);
  const shift = day?.shift;
  const dateLabel = isWorkDate(date) ? workDateLabel(date, { dateStyle: "full" }) : "Choose a date";
  const dateName = credit ? "workDate" : "requestDate";
  async function changeDate(value: string) {
    const id = ++sequence.current;
    setDate(value);
    setDay(null);
    setFailed(false);
    setEdit({ mode: 2, start: "", end: "" });
    if (!isWorkDate(value)) return;
    try {
      const result = await requestDay(kind, value);
      if (sequence.current !== id) return;
      setDay(result);
      setEdit(correction(result));
    } catch {
      if (sequence.current === id) setFailed(true);
    }
  }
  const pending = !day && !failed && isWorkDate(date);
  const dateField = (
    <label className="tl-field">
      {late ? "Date" : "Work date"}
      <input
        type="date"
        required
        id={dateName}
        name={dateName}
        value={date}
        onChange={(e) => void changeDate(e.target.value)}
      />
    </label>
  );
  const summary = (
    <>
      <p>{dateLabel}</p>
      {manual ? (
        <>
          {edit.mode !== 1 && <Info label="Clock in" value={shiftTime(edit.start)} />}
          {edit.mode !== 0 && <Info label="Clock out" value={shiftTime(edit.end)} />}
        </>
      ) : (
        <Info
          label={late ? "Arrival time" : "Credit"}
          value={late ? shiftTime(arrival) : days(Number(amount))}
        />
      )}
    </>
  );
  return (
    <div className="time-leave">
      <div className="tl-intro">
        <div>
          <h1>{config.title}</h1>
          <p>{config.sub}</p>
        </div>
        <div className="tl-actions">
          <Link className="tl-outline" href={`/employee/${config.link}`}>
            <Clock />
            {config.label}
          </Link>
        </div>
      </div>
      <ReviewedRequest
        action={action}
        title={config.form}
        submitLabel={config.submit}
        summary={summary}
        disabled={pending || !isWorkDate(date)}
      >
        {manual ? (
          <>
            {dateField}
            <div className="tl-field">
              What needs correcting?
              <div className="tl-choice">
                {["Clock in", "Clock out", "Both"].map((name, i) => (
                  <button
                    key={name}
                    type="button"
                    disabled={pending}
                    aria-pressed={edit.mode === i}
                    onClick={() => setEdit({ ...edit, mode: i })}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <div className={edit.mode === 2 ? "tl-split" : ""}>
              {edit.mode !== 1 && (
                <label className="tl-field">
                  Correct clock-in time
                  <input
                    type="time"
                    id="clockInTime"
                    name="clockInTime"
                    required
                    disabled={pending}
                    value={edit.start}
                    onChange={(e) => setEdit({ ...edit, start: e.target.value })}
                  />
                </label>
              )}
              {edit.mode !== 0 && (
                <label className="tl-field">
                  Correct clock-out time
                  <input
                    type="time"
                    id="clockOutTime"
                    name="clockOutTime"
                    required
                    disabled={pending}
                    value={edit.end}
                    onChange={(e) => setEdit({ ...edit, end: e.target.value })}
                  />
                </label>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="tl-split">
              {dateField}
              {late ? (
                <label className="tl-field">
                  Arrival time
                  <input
                    type="time"
                    id="actualArrivalTime"
                    name="actualArrivalTime"
                    required
                    value={arrival}
                    onChange={(e) => setArrival(e.target.value)}
                  />
                </label>
              ) : (
                <div className="tl-field">
                  <label htmlFor="creditDays">Credit days</label>
                  <div className="flex items-center rounded-[9px] border border-[#d9e1d8]">
                    <button
                      type="button"
                      className="px-3 py-2"
                      aria-label="Subtract half a day"
                      disabled={Number(amount) <= 0.5}
                      onClick={() => setAmount(String(Math.max(0.1, Number(amount) - 0.5)))}
                    >
                      −
                    </button>
                    <input
                      id="creditDays"
                      name="creditDays"
                      required
                      type="number"
                      min=".1"
                      step=".1"
                      value={amount}
                      className="text-center"
                      style={{ border: 0, paddingInline: 0 }}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <button
                      type="button"
                      className="px-3 py-2"
                      aria-label="Add half a day"
                      onClick={() => setAmount(String(Number(amount) + 0.5))}
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="tl-calc" aria-live="polite">
              <Clock />
              <div>
                <b>
                  {late
                    ? shift && arrival
                      ? difference(shift.startTime, shift.endTime, arrival)
                      : "Arrival comparison"
                    : dateLabel}
                </b>
                <small>
                  {pending
                    ? "Checking date…"
                    : late
                      ? shift
                        ? `Scheduled start · ${shiftTime(shift.startTime)}`
                        : "No shift available"
                      : day?.holiday || "Confirm this was a rest day or public holiday."}
                </small>
              </div>
              {credit && <strong>{days(Number(amount))}</strong>}
            </div>
          </>
        )}
        {failed && (
          <p role="alert">
            Date details unavailable.{" "}
            <button type="button" className="underline" onClick={() => void changeDate(date)}>
              Retry
            </button>
          </p>
        )}
      </ReviewedRequest>
      <div className="tl-rail">
        <section
          className="tl-card"
          style={{ background: "linear-gradient(115deg,#f3f8ee,#e8f3e4)" }}
        >
          <div className="tl-head mb-3">
            <h2>
              {manual ? "Recorded attendance" : late ? "Scheduled shift" : "Replacement leave"}
            </h2>
            <Clock className="size-5" />
          </div>
          {stats ? (
            <>
              <p className="mb-2 text-4xl font-semibold tracking-tight">
                {stats.available} <small>days available</small>
              </p>
              <Info label="Pending approval" value={days(stats.pending)} />
              <Info label="Approved this year" value={days(stats.approvedYtd)} />
              <Info label="Rejected this year" value={days(stats.rejected)} />
            </>
          ) : (
            <>
              <small>{dateLabel}</small>
              {!day ? (
                <p>{pending ? "Loading…" : "Details unavailable"}</p>
              ) : manual ? (
                <>
                  <Info label="Clock in" value={shiftTime(day.start || "")} />
                  <Info label="Clock out" value={day.end ? shiftTime(day.end) : "Not recorded"} />
                  <Link className="tl-link mt-4" href="/employee/timesheet">
                    View timesheet <ChevronRight />
                  </Link>
                </>
              ) : shift ? (
                <>
                  <p className="mt-4 text-2xl font-semibold tracking-tight">
                    {shiftTime(shift.startTime)} – {shiftTime(shift.endTime)}
                  </p>
                  <small>{shift.name}</small>
                </>
              ) : (
                <p>No shift scheduled</p>
              )}
            </>
          )}
        </section>
        <section className="tl-card flex gap-3">
          <FileText className="size-5" />
          <div>
            <b>{config.tip}</b>
            <p className="mt-1 text-[var(--muted)]">{config.help}</p>
          </div>
        </section>
      </div>
      <section
        className={`tl-card tl-history tl-wide ${late ? "tl-late-history" : "tl-request-history"}`}
      >
        <div className="tl-head flex-wrap">
          <h2>{config.history}</h2>
          <HistoryFilter values={rows.map((r) => r.status)} value={filter} onChange={setFilter} />
        </div>
        <div className="tl-labels">
          <span>Date</span>
          <span>{credit ? "Description" : "Reason"}</span>
          {config.columns.map((c) => (
            <span key={c}>{c}</span>
          ))}
          <span>Status</span>
        </div>
        {visible.map((r) => {
          const body = (
            <>
              <span>
                <b>{workDateLabel(r.date, { dateStyle: "medium" })}</b>
                <small className="tl-phone">{r.values.join(" · ")}</small>
              </span>
              <span className="tl-desktop line-clamp-2">{r.note || "—"}</span>
              {r.values.map((v, i) => (
                <span key={i} className="tl-desktop">
                  {v}
                </span>
              ))}
              <Status value={r.status} />
              <ChevronRight />
            </>
          );
          return credit ? (
            <button className="tl-record" key={r.id} onClick={() => setSelected(r)}>
              {body}
            </button>
          ) : (
            <Link className="tl-record" key={r.id} href={`/employee/${kind}/${r.id}`}>
              {body}
            </Link>
          );
        })}
        {!visible.length && (
          <p className="tl-empty">{filter ? "No matching requests." : "No requests yet."}</p>
        )}
        {selected && (
          <TimeDialog
            title={workDateLabel(selected.date, { dateStyle: "full" })}
            close={() => setSelected(null)}
          >
            <Status value={selected.status} />
            <p>{selected.note}</p>
            {selected.values.map((v, i) => (
              <Info key={i} label={config.columns[i] ?? ""} value={v} />
            ))}
          </TimeDialog>
        )}
      </section>
    </div>
  );
}
