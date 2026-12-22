"use client";

import { useState } from "react";
import { recognitionAction } from "@/lib/recognition/actions";
import type { Badge, Person, RecognitionData } from "@/lib/recognition/types";
import { TimeDialog } from "../employee/time-leave";
import { BadgeIcon, PersonAvatar } from "./recognition-icons";
import "./recognition-controls.css";

const paths = {
  search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 21 21",
  plus: "M5 12h14M12 5v14",
  close: "M6 6l12 12M6 18 18 6",
  lock: "M5 10h14q2 0 2 2v8q0 2-2 2H5q-2 0-2-2v-8q0-2 2-2ZM7 10V7a5 5 0 0 1 10 0v3M12 15v2",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2q-8 10 0 20 8-10 0-20Z",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  send: "M22 2 15 22l-4-9-9-4ZM11 13 22 2",
  edit: "M4 16 17 3q2-2 4 0t0 4L8 20l-5 1ZM15 5l4 4M13 21h8",
  next: "m9 6 6 6-6 6",
  shield: "M12 2Q8 5 3 6v6q0 7 9 10 9-3 9-10V6q-5-1-9-4ZM8 12l3 3 5-5",
};

export function ControlIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function RecognitionPreview({
  author,
  recipients,
  detail,
  badge,
  body,
}: {
  author: Pick<Person, "id" | "name">;
  recipients: { name: string }[];
  detail: string;
  badge?: Badge;
  body: string;
}) {
  return (
    <div className="rc-preview">
      <div className="rc-who">
        <PersonAvatar person={author} />
        <div>
          <b>{author.name}</b> recognised <b>{recipients.map((p) => p.name).join(", ")}</b>
          <small>{detail}</small>
        </div>
      </div>
      <div className="rc-praise" data-icon={badge?.icon}>
        {badge && <BadgeIcon icon={badge.icon} />}
        <div>
          <b>{badge?.name ?? "Recognition"}</b>
          <p>{body}</p>
        </div>
      </div>
    </div>
  );
}

export function GiveRecognition({
  data,
  recipient,
  onClose,
  onSent,
}: {
  data: RecognitionData;
  recipient?: Person;
  onClose: () => void;
  onSent: (message: string) => void;
}) {
  const [selected, setSelected] = useState<Person[]>(recipient ? [recipient] : []);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [badgeId, setBadgeId] = useState("");
  const [body, setBody] = useState("");
  const [publicNote, setPublicNote] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const badge = data.badges.find((b) => b.id === badgeId);
  const isPublic = data.wall && publicNote;
  const full = selected.length >= 20;
  const needle = query.trim().toLowerCase();
  const matches = data.colleagues.filter(
    (p) =>
      p.id !== data.viewer?.id &&
      !selected.some((s) => s.id === p.id) &&
      [p.name, p.number, p.department].some((value) => value.toLowerCase().includes(needle)),
  );

  function preview() {
    if (!selected.length) return setError("Choose at least one colleague.");
    if (!badge) return setError("Choose a badge.");
    if (!body.trim()) return setError("Write a short note.");
    setError("");
    setReview(true);
  }

  async function send() {
    if (busy || !badge || publicNote !== isPublic) return;
    setError("");
    setBusy(true);
    try {
      const result = await recognitionAction({
        type: "send",
        to: selected.map((p) => p.id),
        badgeId,
        body: body.trim(),
        isPublic,
      });
      if (result.error) setError(result.error);
      else
        onSent(
          result.success ??
            (isPublic ? "Recognition posted to the company wall." : "Recognition sent privately."),
        );
    } catch {
      setError("Could not confirm delivery. Check Sent before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <TimeDialog
      key={review ? "review" : "edit"}
      title={review ? "Review recognition" : "Give recognition"}
      close={onClose}
      busy={busy}
    >
      <div className="rc-compose">
        {review ? (
          <>
            <p className="rc-info">
              {isPublic
                ? "Company wall · Everyone in your organisation can see the note and all recipients."
                : selected.length === 1
                  ? "Private · Only you and the recipient can read this note."
                  : `Private · ${selected.length} separate notes. Each recipient sees only their own note.`}
            </p>
            {data.viewer && (
              <RecognitionPreview
                author={data.viewer}
                recipients={selected}
                badge={badge}
                detail={isPublic ? "Just now · Company wall" : "Just now · Private"}
                body={body.trim()}
              />
            )}
            {(!badge || publicNote !== isPublic) && (
              <p role="alert" className="tl-error">
                Settings changed. Edit your note before sending.
              </p>
            )}
          </>
        ) : (
          <>
            <b>Who would you like to thank?</b>
            <div className="rc-chips">
              {selected.map((p) => (
                <button
                  key={p.id}
                  aria-label={`Remove ${p.name}`}
                  onClick={() => setSelected(selected.filter((s) => s.id !== p.id))}
                >
                  {p.name} <ControlIcon name="close" />
                </button>
              ))}
            </div>
            <div
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setSearching(false);
              }}
            >
              <label className="rc-search">
                <ControlIcon name="search" />
                <input
                  type="search"
                  aria-label="Search colleagues by name, employee number or department"
                  autoComplete="off"
                  placeholder={full ? "20 recipients selected" : "Search by name or department"}
                  disabled={full}
                  value={query}
                  onFocus={() => setSearching(true)}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              {!full && (!selected.length || searching || needle) && (
                <div className="rc-results" key={needle}>
                  {matches.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setSelected([...selected, p]);
                        setQuery("");
                        setSearching(false);
                      }}
                    >
                      <PersonAvatar person={p} />
                      <span>
                        {p.name}{" "}
                        <small>
                          {p.department} · {p.number}
                        </small>
                      </span>
                      <ControlIcon name="plus" />
                    </button>
                  ))}
                  {!matches.length && <small>No matching colleagues.</small>}
                </div>
              )}
            </div>
            <b>Choose a badge</b>
            <div className="rc-choices rc-badges">
              {data.badges.map((b) => (
                <button key={b.id} aria-pressed={b.id === badgeId} onClick={() => setBadgeId(b.id)}>
                  <BadgeIcon icon={b.icon} />
                  {b.name}
                </button>
              ))}
              {!data.badges.length && <small>No badges available. Contact HR.</small>}
            </div>
            <label className="rc-field">
              Your note
              <textarea
                rows={3}
                maxLength={500}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="What did they do, and how did it help?"
              />
            </label>
            <small className="rc-counter">{body.length} / 500</small>
            <b>Who can see this?</b>
            <div className="rc-choices">
              <button aria-pressed={!isPublic} onClick={() => setPublicNote(false)}>
                <ControlIcon name="lock" />
                Private
              </button>
              {data.wall && (
                <button aria-pressed={isPublic} onClick={() => setPublicNote(true)}>
                  <ControlIcon name="globe" />
                  Company wall
                </button>
              )}
            </div>
            <small>
              {isPublic
                ? "Everyone in your organisation can see the note and all recipients."
                : "Only you and each recipient. Each person gets a separate note."}
            </small>
          </>
        )}
        {error && (
          <p role="alert" className="tl-error">
            {error}
          </p>
        )}
        <div className="rc-footer">
          <button
            className="tl-outline"
            disabled={busy}
            onClick={
              review
                ? () => {
                    setReview(false);
                    setPublicNote(isPublic);
                    setError("");
                  }
                : onClose
            }
          >
            {review ? "Edit" : "Cancel"}
          </button>
          {review ? (
            <button
              className="tl-primary"
              disabled={busy || !badge || publicNote !== isPublic}
              onClick={send}
            >
              <ControlIcon name="send" />
              {busy ? "Sending…" : isPublic ? "Post to wall" : "Send privately"}
            </button>
          ) : (
            <button className="tl-primary" disabled={!data.badges.length} onClick={preview}>
              <ControlIcon name="arrow" />
              Preview note
            </button>
          )}
        </div>
      </div>
    </TimeDialog>
  );
}
