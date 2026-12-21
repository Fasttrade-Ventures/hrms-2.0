"use client";

import Link from "next/link";
import { useState } from "react";
import { submitOvertime } from "@/app/(employee)/employee/actions";
import { Calendar, ChevronRight, Clock, Info } from "@/components/portal/product-icons";
import type { listOvertimeRequests } from "@/lib/employee/requests";
import { workDateLabel } from "@/lib/employee/time-display";
import { HistoryFilter, ReviewedRequest, Status } from "./time-leave";

type Requests = Awaited<ReturnType<typeof listOvertimeRequests>>;

function OvertimeForm({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const [hours, setHours] = useState("2");
  const [rate, setRate] = useState("1.5");
  const amount = Number(hours);
  const valid = Boolean(date) && amount > 0 && amount <= 24;
  const description = `${amount} ${amount === 1 ? "hour" : "hours"} at ${rate}×`;
  const adjust = (delta: number) => setHours(String(Math.min(24, Math.max(.5, amount + delta))));

  return (
    <ReviewedRequest title="overtime" action={submitOvertime} disabled={!valid}
      hint={valid ? description : "Enter a date and up to 24 hours."}
      summary={<p>{date && workDateLabel(date, { dateStyle: "medium" })} · {description}</p>}>
      <div className="tl-split">
        <label className="tl-field">Work date
          <input name="workDate" id="workDate" type="date" required value={date} onChange={e => setDate(e.target.value)} />
        </label>
        <div className="tl-field">
          <label htmlFor="hours">Hours worked</label>
          <div className="tl-stepper flex items-center rounded-[9px] border border-[#d9e1d8]">
            <button type="button" aria-label="Subtract half an hour" className="h-[43px] w-11 shrink-0 rounded-lg text-lg max-sm:w-8" disabled={amount <= .5} onClick={() => adjust(-.5)}>−</button>
            <input name="hours" id="hours" type="number" inputMode="decimal" min=".01" max="24" step=".01" required value={hours} onChange={e => setHours(e.target.value)}
              className="!border-none !p-0 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
            <button type="button" aria-label="Add half an hour" className="h-[43px] w-11 shrink-0 rounded-lg text-lg max-sm:w-8" disabled={amount >= 24} onClick={() => adjust(.5)}>+</button>
          </div>
        </div>
      </div>
      <div role="group" aria-label="Overtime rate" className="tl-field">
        Overtime rate
        <div className="tl-choice">
          {["1.5", "2.0", "3.0"].map(value => (
            <button type="button" key={value} aria-pressed={rate === value} onClick={() => setRate(value)}>{value}×</button>
          ))}
        </div>
        <input name="rateType" type="hidden" value={rate} />
      </div>
    </ReviewedRequest>
  );
}

export function OvertimeView({ today, requests }: { today: string; requests: Requests }) {
  const [filter, setFilter] = useState("");
  const visible = requests.filter(row => !filter || row.status === filter);
  const month = requests.filter(row => row.workDate.startsWith(today.slice(0, 7)));
  const total = (status: string) => Number(month.filter(row => row.status === status)
    .reduce((sum, row) => sum + row.hours, 0).toFixed(2));
  const approved = total("approved");
  const pending = total("pending");
  return (
    <div className="time-leave">
      <div className="tl-intro">
        <div><h1>Overtime</h1><p>Request approval for hours worked outside your shift.</p></div>
        <Link className="tl-outline" href="/employee/schedule"><Calendar />My schedule</Link>
      </div>
      <OvertimeForm today={today} />
      <div className="tl-rail">
        <section className="tl-card !border-[#dbe7d6] !bg-linear-to-br from-[#f2f7eb] to-[#e1efdf]">
          <div className="tl-head">
            <h2 className="!text-base">{workDateLabel(today, { month: "long", year: "numeric" })}</h2>
            <span className="grid size-9 place-items-center rounded-full bg-white text-[var(--green)]"><Clock className="size-5" /></span>
          </div>
          <p className="mt-3 mb-1 text-[34px] leading-tight font-semibold tracking-tight sm:text-[42px]">{approved} <span className="text-lg font-medium">{approved === 1 ? "hour" : "hours"}</span></p>
          <small>Approved overtime</small>
          <div aria-hidden className="mt-5 mb-4 flex h-2 gap-1 overflow-hidden rounded-full bg-[#dde8d9]">
            {!!approved && <span className="rounded-full bg-[#4f865c]" style={{ flex: approved }} />}
            {!!pending && <span className="rounded-full bg-[#e6b252]" style={{ flex: pending }} />}
          </div>
          <div className="tl-head flex-wrap text-[13px] font-medium">
            <span className="tl-row"><i className="size-2 rounded-xs bg-[#4f865c]" />{approved}h approved</span>
            <span className="tl-row"><i className="size-2 rounded-xs bg-[#e6b252]" />{pending}h pending</span>
          </div>
        </section>
        <section className="tl-card flex items-start gap-3">
          <Info className="mt-0.5 size-[18px] text-[var(--green)]" />
          <div><h2 className="!text-sm">Which rate should I choose?</h2>
            <p className="mt-1 leading-relaxed text-[var(--muted)]">Check your team’s overtime policy. If you’re unsure which rate applies to your work date, ask your manager before submitting.</p>
          </div>
        </section>
      </div>
      <section className="tl-card tl-wide tl-history tl-overtime">
        <div className="tl-head">
          <h2>My overtime</h2>
          <HistoryFilter values={requests.map(row => row.status)} value={filter} onChange={setFilter} />
        </div>
        <div className="tl-labels"><span>Work date</span><span>Reason</span><span>Hours</span><span>Rate</span><span>Status</span></div>
        {visible.map(row => (
          <Link className="tl-record" key={row.id} href={`/employee/overtime/${row.id}`}>
            <span><b>{workDateLabel(row.workDate, { day: "numeric", month: "short", year: row.workDate.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" })}</b>
              <small className="tl-shortdate ml-1.5">{workDateLabel(row.workDate, { weekday: "short" })}</small>
              <small className="tl-phone">{row.hours}h · {row.rateType}×</small>
            </span>
            <span className="tl-desktop truncate">{row.reason || "—"}</span>
            <span className="tl-desktop">{row.hours}h</span>
            <span className="tl-desktop">{row.rateType}×</span>
            <Status value={row.status} /><ChevronRight />
          </Link>
        ))}
        {!visible.length && <p className="tl-empty">No overtime requests yet.</p>}
      </section>
    </div>
  );
}
