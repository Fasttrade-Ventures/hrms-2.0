"use client";

import { useActionState, useEffect } from "react";

import {
  deleteBenefitAction,
  savePerkAction,
  type BenefitActionState,
} from "@/app/(hr)/hr/benefits/actions";
import { TimeDialog } from "@/components/employee/time-leave";
import "@/components/portal/field-grid.css";
import "@/components/learning/learning.css";
import { BENEFIT_PERK_CATEGORIES } from "@/lib/benefits/plan-rules";
import type { BenefitRecord } from "@/lib/benefits/service";

const initialState: BenefitActionState = {};

export function PerkDialog({ perk, close }: { perk: BenefitRecord | null; close: () => void }) {
  const [state, action, pending] = useActionState(savePerkAction, initialState);

  useEffect(() => {
    if (state.ok) close();
  }, [state, close]);

  return (
    <TimeDialog
      busy={pending}
      close={close}
      title={perk ? "Edit company perk" : "Add company perk"}
    >
      <form action={action} className="lr-reader lr-form">
        {perk ? <input name="id" type="hidden" value={perk.id} /> : null}
        <div className="field-grid">
          <label className="field-label field-wide">
            Title
            <input defaultValue={perk?.title ?? ""} maxLength={120} name="title" required />
          </label>
          <label className="field-label">
            Category
            <select defaultValue={perk?.category ?? "Other"} name="category">
              {BENEFIT_PERK_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Discount <small>Shown as text, for example 20% off</small>
            <input defaultValue={perk?.discountText ?? ""} maxLength={200} name="discountText" />
          </label>
          <label className="field-label">
            Promo code <small>Optional</small>
            <input defaultValue={perk?.promoCode ?? ""} maxLength={40} name="promoCode" />
          </label>
          <label className="field-label">
            Link <small>Optional, full https:// link</small>
            <input
              defaultValue={perk?.url ?? ""}
              inputMode="url"
              maxLength={2000}
              name="url"
              placeholder="https://"
            />
          </label>
          <label className="field-label field-wide">
            Description
            <textarea
              defaultValue={perk?.description ?? ""}
              maxLength={1000}
              name="description"
              rows={3}
            />
          </label>
          <label className="field-check field-wide">
            <input
              defaultChecked={perk ? perk.active : true}
              name="active"
              type="checkbox"
              value="true"
            />
            Visible to staff
          </label>
        </div>
        {state.error ? <p className="field-error">{state.error}</p> : null}
        <div className="tl-actions">
          <button className="tl-primary" disabled={pending} type="submit">
            {pending ? "Saving…" : "Save perk"}
          </button>
          <button className="tl-outline" onClick={close} type="button">
            Cancel
          </button>
        </div>
      </form>

      {perk ? (
        <form
          action={deleteBenefitAction}
          className="lr-reader"
          onSubmit={(event) => {
            if (!window.confirm(`Delete "${perk.title}"? Staff will no longer see it.`)) {
              event.preventDefault();
            }
          }}
        >
          <input name="id" type="hidden" value={perk.id} />
          <button className="tl-outline" data-danger type="submit">
            Delete perk
          </button>
        </form>
      ) : null}
    </TimeDialog>
  );
}
