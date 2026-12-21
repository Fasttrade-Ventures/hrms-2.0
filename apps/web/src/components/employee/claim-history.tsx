"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight, FileText, HeartPulse } from "@/components/portal/product-icons";
import type { listClaims } from "@/lib/employee/requests";
import { workDateLabel } from "@/lib/employee/time-display";
import { currencyPrefix, currencySymbolLabel, formatMoney, type DisplayCurrency } from "@/lib/money";
import { HistoryFilter, Status } from "./time-leave";
import "./pay-expenses.css";

type Claims = Awaited<ReturnType<typeof listClaims>>;

export function ClaimIcon({ name, mileage }: { name: string; mileage: boolean }) {
  if (!mileage && /medical/i.test(name)) return <HeartPulse />;
  const path = mileage ? "M3 11l3-7h12l3 7v8h-3v-2H6v2H3zM3 11h18M7 14h1m8 0h1"
    : /parking/i.test(name) ? "M10 17V7h3a3 3 0 1 1 0 6h-3M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0"
    : /meal/i.test(name) ? "M3 3v5a3 3 0 0 0 6 0V3M6 3v18M19 21V3q-5 1-5 11h5" : null;
  return path ? (
    <svg aria-hidden viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" strokeLinecap="round"><path d={path} /></svg>
  ) : <FileText />;
}

export function ClaimSummary({ today, currency, approved, pending }: {
  today: string; currency: DisplayCurrency; approved: number; pending: number;
}) {
  return (
    <section className="tl-card pay-summary">
      <div className="tl-head">
        <h2>{workDateLabel(today, { month: "long", year: "numeric" })}</h2>
        <span className="grid size-9 place-items-center rounded-full bg-white text-[var(--green)]">
          <svg aria-hidden width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round">
            <path d="M20 8V4H5a2 2 0 0 0 0 4h16v12H5a2 2 0 0 1-2-2V6m18 6h-5v4h5" />
          </svg>
        </span>
      </div>
      <p className="pay-value"><span>{currencySymbolLabel(currency)}</span> {formatMoney(approved + pending, currency).slice(currencyPrefix(currency).length)}</p>
      <small>Total submitted</small>
      <div aria-hidden className="mt-5 mb-4 flex h-2 gap-1 overflow-hidden rounded-full bg-[#dde8d9]">
        {approved > 0 && <span className="rounded-full bg-[#4f865c]" style={{ flex: approved }} />}
        {pending > 0 && <span className="rounded-full bg-[#e6b252]" style={{ flex: pending }} />}
      </div>
      <div className="tl-head flex-wrap text-[13px] font-medium">
        <span className="tl-row"><i className="size-2 rounded-xs bg-[#4f865c]" />{formatMoney(approved, currency)} approved</span>
        <span className="tl-row"><i className="size-2 rounded-xs bg-[#e6b252]" />{formatMoney(pending, currency)} pending</span>
      </div>
    </section>
  );
}

export function ClaimHistory({ claims, currency }: { claims: Claims; currency: DisplayCurrency }) {
  const [filter, setFilter] = useState("");
  const visible = claims.filter(claim => !filter || claim.status === filter);
  return (
    <section className="tl-card tl-wide tl-history pay-claims scroll-mt-24" id="claim-history" tabIndex={-1}>
      <div className="tl-head">
        <h2>My claims</h2>
        <HistoryFilter values={claims.map(claim => claim.status)} value={filter} onChange={setFilter} />
      </div>
      <div className="tl-labels"><span>Claim type</span><span>Receipt / travel date</span><span>Purpose</span><span>Amount</span><span>Status</span></div>
      {visible.map(claim => (
        <Link className="tl-record" href={`/employee/claims/${claim.id}`} key={claim.id}>
          <span><b className="tl-row"><ClaimIcon name={claim.claimTypeName} mileage={claim.isMileage} />{claim.claimTypeName}</b>
            <small className="tl-phone">{workDateLabel(claim.receiptDate)} · {formatMoney(claim.amount, currency)}</small>
          </span>
          <span className="tl-desktop">{workDateLabel(claim.receiptDate, { dateStyle: "medium" })}</span>
          <span className="tl-desktop">
            {claim.isMileage && claim.origin && claim.destination && <span className="block">{claim.origin} → {claim.destination} · {claim.distanceKm} km</span>}
            {claim.description || (!claim.isMileage && "—")}
          </span>
          <b className="tl-desktop">{formatMoney(claim.amount, currency)}</b>
          <Status value={claim.status} /><ChevronRight />
        </Link>
      ))}
      {!visible.length && <p className="tl-empty">{claims.length ? "No matching claims." : "Your claims will appear here after submission."}</p>}
    </section>
  );
}
