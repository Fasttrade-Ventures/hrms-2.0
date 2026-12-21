"use client";

import Link from "next/link";
import { useState } from "react";
import { Calendar, ChevronRight, FileText } from "@/components/portal/product-icons";
import type { PayslipSummary } from "@/lib/employee/payslips";
import { currencyPrefix, currencySymbolLabel, formatMoney, type DisplayCurrency } from "@/lib/money";
import "./time-leave.css";
import "./pay-expenses.css";

export function PayslipsView({ payslips, currency, initiallyHidden }: {
  payslips: PayslipSummary[]; currency: DisplayCurrency; initiallyHidden: boolean;
}) {
  const latest = payslips[0];
  const years = Array.from(new Set(payslips.map(row => row.periodYear)));
  const [year, setYear] = useState(latest?.periodYear);
  const [hidden, setHidden] = useState(initiallyHidden);
  const money = (value: number) => hidden ? `${currencyPrefix(currency)}••••••` : formatMoney(value, currency);
  const href = (id: string) => `/employee/payslips/${id}${hidden ? "?hidden=1" : ""}`;
  function togglePrivacy() {
    const url = new URL(window.location.href);
    if (hidden) url.searchParams.delete("hidden");
    else url.searchParams.set("hidden", "1");
    window.history.replaceState(null, "", url);
    setHidden(!hidden);
  }

  return (
    <div className="time-leave">
      <div className="tl-intro">
        <div><h1>Payslips</h1><p>View your take-home pay and past payslips.</p></div>
        {latest && <button type="button" className="tl-outline" onClick={togglePrivacy}>
          <svg aria-hidden viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round">
            <path d="M2 12Q12-4 22 12Q12 28 2 12Z" /><circle cx="12" cy="12" r="3" />
            {!hidden && <path d="M3 3l18 18" />}
          </svg>
          {hidden ? "Show amounts" : "Hide amounts"}
        </button>}
      </div>
      {!latest ? (
        <section className="tl-card tl-wide tl-empty">
          <h2>No payslips available yet</h2>
          <p className="mt-2">Your payslips will appear here once payroll is finalized.</p>
        </section>
      ) : (
        <>
          <section className="tl-card tl-clock pay-hero">
            <div className="flex flex-wrap items-center gap-3 font-medium">
              <span className="tl-status good">Latest payslip</span>{latest.periodLabel}
            </div>
            <div>
              <small>Take-home pay</small>
              <p className="pay-value"><span>{currencySymbolLabel(currency)}</span> {money(latest.netPay).slice(currencyPrefix(currency).length)}</p>
            </div>
            <dl className="flex flex-wrap gap-4 sm:gap-6">
              <div><dt><small>Gross pay</small></dt><dd>{money(latest.grossPay)}</dd></div>
              <div className="border-l border-[#bccdbd] pl-4 sm:pl-6"><dt><small>Deductions</small></dt><dd>{money(latest.totalDeductions)}</dd></div>
            </dl>
            <Link className="tl-primary" href={href(latest.id)}>View payslip
              <svg aria-hidden viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
            </Link>
          </section>
          <section className="tl-card pay-breakdown">
            <div className="tl-head"><h2>Deductions</h2><small>{latest.periodLabel}</small></div>
            <dl>
              {latest.deductions.map(row => (
                <div key={row.label}><dt>{row.label}</dt><dd>{money(row.amount)}</dd></div>
              ))}
              <div><dt>Total deductions</dt><dd>{money(latest.totalDeductions)}</dd></div>
            </dl>
          </section>
          <section className="tl-card tl-wide tl-history pay-history">
            <div className="tl-head">
              <h2>Payslip history</h2>
              <label className="tl-filter">
                <Calendar />
                <select aria-label="Year" value={year} onChange={event => setYear(Number(event.target.value))}>
                  {years.map(value => <option key={value}>{value}</option>)}
                </select>
                <ChevronRight className="rotate-90" />
              </label>
            </div>
            <div className="tl-labels"><span>Pay period</span><span>Gross pay</span><span>Deductions</span><span>Take-home pay</span></div>
            {payslips.filter(row => row.periodYear === year).map(row => (
              <Link key={row.id} className="tl-record" href={href(row.id)}>
                <b className="tl-row"><FileText />{row.periodLabel}</b>
                <span className="tl-desktop">{money(row.grossPay)}</span>
                <span className="tl-desktop">{money(row.totalDeductions)}</span>
                <b className="!text-[var(--green)]">{money(row.netPay)}</b>
                <ChevronRight />
              </Link>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
