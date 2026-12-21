"use client";

import { startTransition, useActionState, useRef, useState, type ReactNode } from "react";
import { submitClaim } from "@/app/(employee)/employee/actions";
import { CheckSquare, X } from "@/components/portal/product-icons";
import { workDateLabel } from "@/lib/employee/time-display";
import { ClaimIcon } from "./claim-history";
import { TimeDialog } from "./time-leave";
import { currencySymbolLabel, formatMoney, type DisplayCurrency } from "@/lib/money";

export type ClaimTypeOption = {
  id: string;
  name: string;
  max_amount: number | null;
  is_mileage?: boolean | null;
  rate_per_km?: number | null;
  requires_receipt?: boolean | null;
};

export function ClaimSubmissionForm({
  claimTypes,
  today,
  currency = "MYR",
  children,
}: {
  claimTypes: ClaimTypeOption[];
  today: string;
  currency?: DisplayCurrency;
  children: ReactNode;
}) {
  const expenses = claimTypes.filter(type => !type.is_mileage);
  const mileage = claimTypes.filter(type => type.is_mileage);
  const [typeId, setTypeId] = useState(expenses[0]?.id ?? mileage[0]?.id);
  const selected = claimTypes.find(type => type.id === typeId);
  const miles = Boolean(selected?.is_mileage);
  const types = miles ? mileage : expenses;
  const [distance, setDistance] = useState("");
  const [amount, setAmount] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const receipt = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [review, setReview] = useState<FormData | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [state, dispatch, pending] = useActionState(async (prev: Parameters<typeof submitClaim>[0], data: FormData) => {
    const result = await submitClaim(prev, data);
    if (result.success) {
      form.current?.reset();
      setDistance("");
      setAmount("");
      setFileName("");
      setFileError("");
    }
    return result;
  }, {});
  const rate = Number(selected?.rate_per_km ?? 0);
  const total = miles ? Number((Number(distance) * rate).toFixed(2)) : Number(amount);
  const limit = selected?.max_amount;
  const warning = miles && rate <= 0 ? "Ask HR to set a mileage rate for this claim type."
    : limit != null && total > limit ? `The maximum for this claim is ${formatMoney(limit, currency)}.`
    : fileError;
  const clearFile = () => {
    if (receipt.current) receipt.current.value = "";
    setFileName("");
    setFileError("");
  };
  const choose = (id: string) => {
    if (id === typeId) return;
    setShowResult(false);
    clearFile();
    setTypeId(id);
  };
  const purpose = (
    <label className="tl-field"><span>Purpose <small>(optional)</small></span>
      <input id="description" name="description" maxLength={2000} placeholder="What was this for?" />
    </label>
  );
  return (
    <>
      <form ref={form} className="tl-card tl-form" onChange={() => setShowResult(false)} onSubmit={event => {
        event.preventDefault();
        if (!selected || warning || pending || review) return;
        const data = new FormData(event.currentTarget);
        data.set("amount", total.toFixed(2));
        setReview(data);
      }}>
        <h2>New claim</h2>
        {!selected ? <p className="tl-empty">No claim types are available. Please contact HR.</p> : (
          <fieldset disabled={pending} className="contents">
            <div className="tl-choice !grid-cols-2">
              {[expenses, mileage].map((options, i) => (
                <button type="button" key={i} disabled={!options.length} aria-pressed={miles === Boolean(i)}
                  onClick={() => options[0] && choose(options[0].id)}>
                  <ClaimIcon mileage={Boolean(i)} name="" />{i ? "Mileage" : "Expense"}
                </button>
              ))}
            </div>
            <input type="hidden" name="isMileage" value={String(miles)} />
            <div className="tl-split">
              {miles && types.length === 1 ? <input type="hidden" name="claimTypeId" value={typeId} /> : (
                <label className="tl-field">Claim type
                  <select id="claimTypeId" name="claimTypeId" value={typeId} onChange={e => choose(e.target.value)} required>
                    {types.map(type => <option value={type.id} key={type.id}>{type.name}</option>)}
                  </select>
                </label>
              )}
              <label className="tl-field">{miles ? "Travel date" : "Receipt date"}
                <input type="date" name="receiptDate" id="receiptDate" defaultValue={today} required />
              </label>
              {miles && <label className="tl-field">Distance (km)
                <input type="number" inputMode="decimal" name="distanceKm" id="distanceKm" min="0.1" step="0.1" placeholder="0.0"
                  value={distance} required onChange={e => setDistance(e.target.value)} />
              </label>}
            </div>
            {miles && <>
              <div className="tl-split">
                <label className="tl-field">Origin<input name="origin" id="origin" maxLength={255} required pattern=".*\S.*" placeholder="Starting point" /></label>
                <label className="tl-field">Destination<input name="destination" id="destination" maxLength={255} required pattern=".*\S.*" placeholder="End point" /></label>
              </div>
              <input type="hidden" name="ratePerKm" value={rate} />
              <div className="tl-calc" aria-live="polite">
                <ClaimIcon mileage name="" />{formatMoney(rate, currency)} per km<strong>{formatMoney(total, currency)}</strong>
              </div>
            </>}
            <div className={miles ? undefined : "tl-split"}>
              {!miles && <label className="tl-field">Amount ({currencySymbolLabel(currency)})
                <input id="amount" name="amount" inputMode="decimal" type="number" placeholder="0.00" min=".01" step=".01"
                  required value={amount} onChange={e => setAmount(e.target.value)} />
              </label>}
              {purpose}
            </div>
            {limit != null && <small>Maximum per claim: {formatMoney(limit, currency)}</small>}
            <div className="tl-field">
              <div className="tl-head">
                <label htmlFor="receipt">Receipt{!selected.requires_receipt && <small> (optional)</small>}</label>
                {fileName && <button type="button" onClick={clearFile} className="tl-link"><X />Remove</button>}
              </div>
              <label className="pay-drop">
                <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 17a5 5 0 1 1 0-10 6.5 6.5 0 0 1 12 2 4 4 0 0 1 0 8M12 21V11m-4 4 4-4 4 4" />
                </svg>
                <span>{fileName || "Choose a file or drop it here"}</span>
                <small>PDF, JPG, PNG, DOC or DOCX · Up to 10 MB</small>
                <input ref={receipt} type="file" id="receipt" name="receipt" required={Boolean(selected.requires_receipt)}
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" onChange={e => {
                    const file = e.target.files?.[0];
                    setFileName(file?.name ?? "");
                    setFileError(!file ? "" : !file.size ? "The file is empty." : file.size > 10 * 1024 * 1024
                      ? "Choose a file up to 10 MB." : !/\.(pdf|png|jpe?g|docx?)$/i.test(file.name) ? "Choose a supported receipt format." : "");
                  }} />
              </label>
            </div>
            {!pending && (warning || (showResult && state.error)) && <p className="tl-error" role="alert">{warning || state.error}</p>}
            {!pending && showResult && state.success && <p role="status" className="text-[var(--green)]">{state.success}</p>}
            <button type="submit" className="tl-primary self-end max-[791px]:w-full" disabled={Boolean(warning) || pending}>
              {pending ? "Submitting…" : "Review claim"}
              <svg aria-hidden viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
            </button>
          </fieldset>
        )}
      </form>
      <aside className="tl-rail">
        {children}
        {selected && <section className="tl-card flex items-start gap-3">
          <CheckSquare className="mt-0.5 size-[18px] text-[var(--green)]" />
          <div><h2 className="!text-sm">Before you submit</h2>
            <p className="mt-1 leading-relaxed text-[var(--muted)]">{miles
              ? "Enter the total distance travelled, including the return journey if applicable. The amount uses your company’s mileage rate."
              : "Make sure the merchant, date and total are visible on your receipt. Use the date on the receipt for earlier expenses."}</p>
          </div>
        </section>}
      </aside>
      {review && <TimeDialog title="Review claim" close={() => setReview(null)}>
        <p>{selected?.name} · {workDateLabel(String(review.get("receiptDate")), { dateStyle: "medium" })}</p>
        {miles && <p>{String(review.get("origin"))} → {String(review.get("destination"))} · {distance} km</p>}
        <div className="tl-calc">Claim amount<strong>{formatMoney(total, currency)}</strong></div>
        {review.get("description") && <p>{String(review.get("description"))}</p>}
        {fileName && <p>Receipt: {fileName}</p>}
        <div className="tl-actions">
          <button className="tl-outline" onClick={() => setReview(null)}>Edit</button>
          <button className="tl-primary" disabled={pending} onClick={() => {
            setShowResult(true);
            startTransition(() => dispatch(review));
            setReview(null);
          }}>Submit claim</button>
        </div>
      </TimeDialog>}
    </>
  );
}
