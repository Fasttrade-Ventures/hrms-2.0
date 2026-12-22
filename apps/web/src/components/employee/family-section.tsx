"use client";

import { useActionState, useCallback, useEffect, useState, type FormEvent } from "react";

import {
  deleteContactAction,
  deleteDependentAction,
  saveContactAction,
  saveDependentAction,
  type FamilyActionState,
} from "@/app/(employee)/employee/profile/family/actions";
import { formatBenefitDate } from "@/lib/benefits/plan-rules";
import type { DependentRecord, EmergencyContactRecord } from "@/lib/employees/family";
import "@/components/portal/field-grid.css";
import "@/components/learning/learning.css";
import "@/components/forms/forms.css";

import { DetailCard } from "./detail";
import { TimeDialog } from "./time-leave";
import { Plus } from "@/components/portal/product-icons";

const initialState: FamilyActionState = {};

function confirmRemove(label: string) {
  return (event: FormEvent<HTMLFormElement>) => {
    if (!window.confirm(`Remove ${label}?`)) event.preventDefault();
  };
}

export function FamilySection({
  contacts,
  dependents,
  today,
}: {
  contacts: EmergencyContactRecord[];
  dependents: DependentRecord[];
  today: string;
}) {
  // null = closed, "new" = adding, otherwise the record being edited.
  const [contactTarget, setContactTarget] = useState<EmergencyContactRecord | "new" | null>(null);
  const [dependentTarget, setDependentTarget] = useState<DependentRecord | "new" | null>(null);

  const closeContact = useCallback(() => setContactTarget(null), []);
  const closeDependent = useCallback(() => setDependentTarget(null), []);

  return (
    <div className="tl-rail">
      <DetailCard title="Emergency contacts">
        {contacts.length === 0 ? (
          <p className="lr-note">No emergency contacts yet. Add someone HR can call.</p>
        ) : null}
        {contacts.map((contact) => (
          <div className="lr-row" key={contact.id}>
            <div className="lr-main">
              <b>{contact.name}</b>
              <small>
                {contact.relationship ?? "Relationship not set"} · {contact.phone}
              </small>
            </div>
            <button className="tl-outline" onClick={() => setContactTarget(contact)} type="button">
              Edit
            </button>
            <form action={deleteContactAction} onSubmit={confirmRemove(contact.name)}>
              <input name="id" type="hidden" value={contact.id} />
              <button className="tl-outline" data-danger type="submit">
                Remove
              </button>
            </form>
          </div>
        ))}
        <div className="tl-actions">
          <button className="tl-primary" onClick={() => setContactTarget("new")} type="button">
            <Plus /> Add contact
          </button>
        </div>
      </DetailCard>

      <DetailCard title="Dependents">
        {dependents.length === 0 ? <p className="lr-note">No dependents listed.</p> : null}
        {dependents.map((dependent) => (
          <div className="lr-row" key={dependent.id}>
            <div className="lr-main">
              <b>{dependent.name}</b>
              <small>
                {dependent.type === "spouse" ? "Spouse" : "Child"}
                {dependent.icNumber ? ` · IC ${dependent.icNumber}` : ""}
                {dependent.dateOfBirth ? ` · Born ${formatBenefitDate(dependent.dateOfBirth)}` : ""}
                {dependent.type === "spouse"
                  ? ` · Working ${dependent.isWorking === null ? "not set by HR" : dependent.isWorking ? "yes" : "no"}`
                  : ""}
              </small>
            </div>
            <button
              className="tl-outline"
              onClick={() => setDependentTarget(dependent)}
              type="button"
            >
              Edit
            </button>
            <form action={deleteDependentAction} onSubmit={confirmRemove(dependent.name)}>
              <input name="id" type="hidden" value={dependent.id} />
              <button className="tl-outline" data-danger type="submit">
                Remove
              </button>
            </form>
          </div>
        ))}
        <div className="tl-actions">
          <button className="tl-outline" onClick={() => setDependentTarget("new")} type="button">
            <Plus /> Add dependent
          </button>
        </div>
      </DetailCard>

      {contactTarget ? (
        <ContactDialog
          close={closeContact}
          contact={contactTarget === "new" ? null : contactTarget}
          key={contactTarget === "new" ? "new" : contactTarget.id}
        />
      ) : null}

      {dependentTarget ? (
        <DependentDialog
          close={closeDependent}
          dependent={dependentTarget === "new" ? null : dependentTarget}
          key={dependentTarget === "new" ? "new" : dependentTarget.id}
          today={today}
        />
      ) : null}
    </div>
  );
}

function ContactDialog({
  contact,
  close,
}: {
  contact: EmergencyContactRecord | null;
  close: () => void;
}) {
  const [state, action, pending] = useActionState(saveContactAction, initialState);

  useEffect(() => {
    if (state.ok) close();
  }, [state, close]);

  return (
    <TimeDialog
      busy={pending}
      close={close}
      title={contact ? "Edit emergency contact" : "Add emergency contact"}
    >
      <form action={action} className="lr-reader lr-form">
        {contact ? <input name="id" type="hidden" value={contact.id} /> : null}
        <div className="field-grid">
          <label className="field-label field-wide">
            Name
            <input defaultValue={contact?.name ?? ""} maxLength={120} name="name" required />
          </label>
          <label className="field-label">
            Relationship <small>Optional</small>
            <input
              defaultValue={contact?.relationship ?? ""}
              maxLength={60}
              name="relationship"
              placeholder="Spouse, parent, sibling"
            />
          </label>
          <label className="field-label">
            Phone
            <input
              defaultValue={contact?.phone ?? ""}
              inputMode="tel"
              name="phone"
              placeholder="+60 12-345 6789"
              required
            />
          </label>
        </div>
        {state.error ? <p className="field-error">{state.error}</p> : null}
        <div className="tl-actions">
          <button className="tl-primary" disabled={pending} type="submit">
            {pending ? "Saving…" : "Save contact"}
          </button>
          <button className="tl-outline" onClick={close} type="button">
            Cancel
          </button>
        </div>
      </form>
    </TimeDialog>
  );
}

function DependentDialog({
  dependent,
  today,
  close,
}: {
  dependent: DependentRecord | null;
  today: string;
  close: () => void;
}) {
  const [state, action, pending] = useActionState(saveDependentAction, initialState);

  useEffect(() => {
    if (state.ok) close();
  }, [state, close]);

  return (
    <TimeDialog busy={pending} close={close} title={dependent ? "Edit dependent" : "Add dependent"}>
      <form action={action} className="lr-reader lr-form">
        {dependent ? <input name="id" type="hidden" value={dependent.id} /> : null}
        <div className="field-grid">
          <label className="field-label">
            Relationship
            <select defaultValue={dependent?.type ?? "child"} name="type">
              <option value="child">Child</option>
              <option value="spouse">Spouse</option>
            </select>
          </label>
          <label className="field-label">
            Full name
            <input defaultValue={dependent?.name ?? ""} maxLength={150} name="name" required />
          </label>
          <label className="field-label">
            IC number <small>Optional</small>
            <input
              defaultValue={dependent?.icNumber ?? ""}
              name="ic"
              placeholder="150812-10-5532"
            />
          </label>
          <label className="field-label">
            Date of birth <small>Optional</small>
            <input
              defaultValue={dependent?.dateOfBirth ?? ""}
              max={today}
              name="dateOfBirth"
              type="date"
            />
          </label>
          <p className="field-hint field-wide">
            HR sets working status because it affects tax. Ask HR if it has changed.
          </p>
        </div>
        {state.error ? <p className="field-error">{state.error}</p> : null}
        <div className="tl-actions">
          <button className="tl-primary" disabled={pending} type="submit">
            {pending ? "Saving…" : "Save dependent"}
          </button>
          <button className="tl-outline" onClick={close} type="button">
            Cancel
          </button>
        </div>
      </form>
    </TimeDialog>
  );
}
