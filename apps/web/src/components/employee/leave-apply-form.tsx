"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileMinus,
  HeartPulse,
} from "@/components/portal/product-icons";

import { applyLeave } from "@/app/(employee)/employee/actions";
import { ReviewedRequest } from "./time-leave";
import { workDateLabel } from "@/lib/employee/time-display";
import { daysToHours, hoursToDays } from "@hrms/domain";
import { leaveRequestDays } from "@/lib/leave/request-days";
import { findOverlappingLeave, type LeaveDateSpan } from "@/lib/leave/overlap-utils";
import type { LeaveBalanceRow, LeaveTypeOption } from "@/lib/employee/leave";
import type { LeaveUnits } from "@/lib/leave/units";

const DEFAULT_UNITS: LeaveUnits = { country: "MY", standardDayHours: 8 };

/** Trims floating point noise for display, for example 22.8000000001 -> 22.8. */
function formatHours(hours: number): string {
  return String(Math.round(hours * 100) / 100);
}

type DurationMode = "full" | "half_am" | "half_pm";

const modes = { full: "Full day", half_am: "Morning", half_pm: "Afternoon" } as const;

function DurationIcon({ mode }: { mode: DurationMode }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {mode === "full" ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></> :
        <><path d="M2 20h20M2 16h2m16 0h2M7 16a5 5 0 0 1 10 0M5 9l1 1m12 0 1-1M12 2v6" /><path d={mode === "half_am" ? "m9 5 3-3 3 3" : "m9 5 3 3 3-3"} /></>}
    </svg>
  );
}

function formatLeaveLabel(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("annual")) return "Annual";
  if (lower.includes("medical") || lower.includes("mc")) return "Medical";
  if (lower.includes("hospital")) return "Hospitalization";
  if (lower.includes("replacement")) return "Replacement";
  if (lower.includes("emergency")) return "Emergency";
  if (lower.includes("unpaid")) return "Unpaid";
  if (lower.includes("maternity")) return "Maternity";
  if (lower.includes("paternity")) return "Paternity";
  if (lower.includes("compassionate")) return "Compassionate";
  if (lower.includes("marriage")) return "Marriage";
  const cleaned = name.replace(/\s*leave\b/gi, "").trim();
  return cleaned || name;
}

function getLeaveIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes("annual")) return Calendar;
  if (lower.includes("medical") || lower.includes("mc")) return HeartPulse;
  if (lower.includes("hospital")) return Building2;
  if (lower.includes("replacement")) return Clock;
  if (lower.includes("emergency")) return AlertCircle;
  if (lower.includes("unpaid")) return FileMinus;
  return Briefcase;
}

function getLeaveTypePriority(name: string): number {
  const lower = name.toLowerCase();
  if (lower.includes("annual")) return 1;
  if (lower.includes("medical") || lower.includes("mc")) return 2;
  if (lower.includes("hospital")) return 3;
  if (lower.includes("emergency")) return 4;
  if (lower.includes("replacement")) return 5;
  if (lower.includes("unpaid")) return 99;
  return 50;
}

export function LeaveApplyForm({
  leaveTypes,
  balances,
  defaultStartDate,
  defaultEndDate,
  existingRequests = [],
  holidays = [],
  units = DEFAULT_UNITS,
  holidayNames,
  today,
  children,
  calendarEnabled,
}: {
  leaveTypes: LeaveTypeOption[];
  balances: LeaveBalanceRow[];
  defaultStartDate: string;
  defaultEndDate: string;
  existingRequests?: LeaveDateSpan[];
  holidays?: string[];
  units?: LeaveUnits;
  holidayNames: Record<string, string>;
  today: string;
  children: ReactNode;
  calendarEnabled: boolean;
}) {
  const isAu = units.country === "AU";
  const standardDayHours = units.standardDayHours;
  const [hoursInput, setHoursInput] = useState<string | null>(null);
  const types = [...leaveTypes].sort((a, b) => getLeaveTypePriority(a.name) - getLeaveTypePriority(b.name));
  const [selectedLeaveTypeId, setSelectedLeaveTypeId] = useState(types[0]?.id ?? "");
  const [durationMode, setDurationMode] = useState<DurationMode>("full");
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [endDate, setEndDate] = useState(defaultEndDate);
  const [month, setMonth] = useState(defaultStartDate.slice(0, 7));
  const [choosingEnd, setChoosingEnd] = useState(false);

  const selectedType = leaveTypes.find((t) => t.id === selectedLeaveTypeId);
  const requiresAttachment = selectedType?.requiresAttachment ?? false;

  // Check if selected dates overlap with any active leave request
  const overlappingRequest = findOverlappingLeave(startDate, endDate, existingRequests);

  const half = durationMode !== "full";
  const workingDays = startDate && endDate && startDate <= endDate
    ? leaveRequestDays(startDate, endDate, half, holidays) : 0;
  const selectedBalance = balances.find((b) => b.leaveTypeId === selectedLeaveTypeId);

  // Australia enters hours. The field follows the selected dates until the employee edits it.
  const maxHours = daysToHours(workingDays, standardDayHours);
  const hoursValue = hoursInput ?? (workingDays > 0 ? formatHours(maxHours) : "");
  const enteredHours = Number(hoursValue);
  const hoursValid =
    hoursValue !== "" && Number.isFinite(enteredHours) && enteredHours > 0 && enteredHours <= maxHours;
  const requestedDays = isAu
    ? hoursValid
      ? Math.round(hoursToDays(enteredHours, standardDayHours) * 100) / 100
      : 0
    : workingDays;

  const overBalance =
    Boolean(selectedLeaveTypeId) &&
    !selectedType?.isUnpaid &&
    requestedDays > 0 &&
    selectedBalance != null &&
    requestedDays > selectedBalance.remainingDays;

  const amount = (days: number) => {
    const value = isAu ? daysToHours(days, standardDayHours) : days;
    return `${formatHours(value)} ${isAu ? "hour" : "day"}${value === 1 ? "" : "s"}`;
  };
  const remaining = selectedBalance && !selectedType?.isUnpaid ? selectedBalance.remainingDays - requestedDays : null;
  const first = new Date(`${month}-01T00:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7;
  const monthDate = (delta: number, day: number) => {
    const date = new Date(first);
    date.setUTCMonth(first.getUTCMonth() + delta, day);
    return date.toISOString().slice(0, 10);
  };
  const monthLength = Number(monthDate(1, 0).slice(8));
  const monthTitle = workDateLabel(`${month}-01`, { month: "long", year: "numeric" });
  const monthHolidays = holidays.filter(date => date.startsWith(month)).sort();
  const setRange = (start: string, end: string) => {
    setStartDate(start);
    setEndDate(end);
    setHoursInput(null);
    setChoosingEnd(false);
  };
  const warning = !selectedType ? "No leave types available. Contact HR."
    : !startDate || !endDate ? "Select both dates."
    : startDate > endDate ? "The end date must be on or after the start date."
    : overlappingRequest ? "These dates overlap an existing request."
    : !workingDays ? "Choose a range that includes a working day."
    : isAu && !hoursValid ? `Enter up to ${formatHours(maxHours)} hours.`
    : overBalance ? "Not enough leave remaining for these dates." : null;

  return (
    <>
      <ReviewedRequest action={applyLeave} title="leave" disabled={Boolean(warning)}
        reasonPrefix={half ? `[${modes[durationMode]} half-day]` : ""}
        summary={<p>{selectedType?.name} · {amount(requestedDays)}<br />
          {startDate && workDateLabel(startDate, { dateStyle: "medium" })}
          {endDate && endDate !== startDate && ` – ${workDateLabel(endDate, { dateStyle: "medium" })}`}</p>}>
        <div className="tl-field" role="group" aria-label="Leave type">
          Leave type
          <input type="hidden" name="leaveTypeId" value={selectedLeaveTypeId} />
          <div className="tl-types">
            {types.map(type => {
              const Icon = getLeaveIcon(type.name);
              const selected = type.id === selectedLeaveTypeId;
              const balance = balances.find(row => row.leaveTypeId === type.id);
              return (
                <button key={type.id} type="button" title={type.name} aria-pressed={selected}
                  onClick={() => setSelectedLeaveTypeId(type.id)}>
                  <Icon />
                  <span>{formatLeaveLabel(type.name)}</span>
                  <small>{type.isUnpaid ? "Unpaid leave" : balance ? `${amount(balance.remainingDays)} left` : "No balance set"}</small>
                  {selected && <Check className="tl-check" />}
                </button>
              );
            })}
          </div>
        </div>
        {!isAu && (
          <div className="tl-field" role="group" aria-label="Duration">
            Duration
            <div className="tl-choice">
              {(Object.keys(modes) as DurationMode[]).map(mode => (
                <button key={mode} type="button" aria-pressed={durationMode === mode} onClick={() => {
                  setDurationMode(mode);
                  setChoosingEnd(false);
                  if (mode !== "full") setEndDate(startDate);
                }}><DurationIcon mode={mode} />{modes[mode]}</button>
              ))}
            </div>
            {half && <input type="hidden" name="halfDay" value="on" />}
          </div>
        )}
        <div className="tl-split">
          <label className="tl-field">From
            <input type="date" required name="startDate" id="startDate" value={startDate} onChange={e => {
              const date = e.target.value;
              if (date) setMonth(date.slice(0, 7));
              setRange(date, half || endDate === startDate || date > endDate ? date : endDate);
            }} />
          </label>
          <label className="tl-field">To
            <input type="date" required name="endDate" id="endDate" value={endDate} min={startDate} disabled={half} onChange={e => {
              if (e.target.value) setMonth(e.target.value.slice(0, 7));
              setRange(startDate, e.target.value);
            }} />
          </label>
          {half && <input type="hidden" name="endDate" value={startDate} />}
        </div>
        {isAu && <label className="tl-field">Leave hours
          <input name="hours" type="number" step="0.01" min="0.01" max={maxHours} required value={hoursValue} onChange={e => setHoursInput(e.target.value)} />
        </label>}
        <div className="tl-calc" aria-live="polite">
          <Calendar className="text-[var(--green)]" />
          <span><b>{amount(requestedDays)} requested</b><small>Weekends and public holidays excluded.</small></span>
          {remaining !== null && !overBalance && <strong>{amount(remaining)} left</strong>}
        </div>
        {warning && <p className="tl-error" role="alert">{warning}{" "}
          {overlappingRequest?.id && <Link className="underline" href={`/employee/leave/${overlappingRequest.id}`}>View request</Link>}
        </p>}
        {startDate && startDate < today && <small>This is a backdated leave request.</small>}
        {requiresAttachment && <label className="tl-field">Supporting document (required)
          <input type="file" name="file" key={selectedLeaveTypeId} required accept="image/*,.pdf" />
        </label>}
      </ReviewedRequest>
      <aside className="tl-rail">
        <section className="tl-card tl-calendar">
          <div className="tl-head">
            <h2>{calendarEnabled ? <Link href="/employee/calendar" className="hover:underline">{monthTitle}</Link> : monthTitle}</h2>
            <div className="tl-actions">
              <button type="button" aria-label="Previous month" onClick={() => setMonth(monthDate(-1, 1).slice(0, 7))}><ChevronLeft /></button>
              <button type="button" aria-label="Next month" onClick={() => setMonth(monthDate(1, 1).slice(0, 7))}><ChevronRight /></button>
            </div>
          </div>
          <div className="tl-month">
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(label => <small key={label}>{label}</small>)}
            {Array.from({ length: monthLength }, (_, i) => {
              const date = monthDate(0, i + 1);
              const holiday = monthHolidays.includes(date);
              return (
                <button key={date} type="button" style={!i ? { gridColumnStart: offset + 1 } : undefined}
                  aria-pressed={Boolean(startDate && date >= startDate && date <= endDate)}
                  aria-current={today === date ? "date" : undefined}
                  aria-label={`${workDateLabel(date, { dateStyle: "full" })}${holiday ? `, ${holidayNames[date] ?? "Public holiday"}` : ""}`}
                  data-weekend={(offset + i) % 7 >= 5} data-holiday={holiday}
                  onClick={() => {
                    if (choosingEnd && date >= startDate) setRange(startDate, date);
                    else {
                      setRange(date, date);
                      setChoosingEnd(!half);
                    }
                  }}>{i + 1}</button>
              );
            })}
          </div>
          {monthHolidays.length > 0 && <div className="mt-4 space-y-1 border-t border-[var(--line)] pt-4">
            {monthHolidays.map(date => <p className="tl-row text-[13px]" key={date}>
              <span className="size-2 shrink-0 rounded-full bg-amber-500" />{workDateLabel(date)} · {holidayNames[date] ?? "Public holiday"}
            </p>)}
          </div>}
        </section>
        {children}
      </aside>
    </>
  );
}
