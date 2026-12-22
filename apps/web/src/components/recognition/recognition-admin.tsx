"use client";

import Link from "next/link";
import { useState } from "react";
import { recognitionAction } from "@/lib/recognition/actions";
import { symbols, type RecognitionCommand, type RecognitionData } from "@/lib/recognition/types";
import { DetailCard, DetailPage } from "../employee/detail";
import { TimeDialog } from "../employee/time-leave";
import { ControlIcon, RecognitionPreview } from "./give-recognition";
import { BadgeIcon } from "./recognition-icons";

type AdminCommand = Extract<RecognitionCommand, { type: "badge" | "wall" | "moderate" }>;
const reportsUrl = "/hr/recognition?tab=reports";

export function RecognitionAdmin({ data }: { data: RecognitionData }) {
  const [dialog, setDialog] = useState<AdminCommand | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const reports = data.tab === "reports";
  const posts = data.posts.filter((p) => p.isPublic);
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: data.timeZone,
  });
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: data.timeZone,
  });

  function open(command: AdminCommand | null) {
    setMessage("");
    setError("");
    setDialog(command);
  }

  async function save(command: AdminCommand) {
    if (busy) return;
    if (command.type === "badge" && !command.name.trim()) return setError("Enter a badge name.");
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await recognitionAction(
        command.type === "badge" ? { ...command, name: command.name.trim() } : command,
      );
      if (result.error) return setError(result.error);
      setDialog(null);
      setMessage(result.success ?? "Changes saved.");
    } catch {
      setError("Could not save changes. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const title =
    dialog?.type === "badge"
      ? dialog.id
        ? "Edit badge"
        : "Add badge"
      : dialog?.type === "wall"
        ? "Turn off the company wall?"
        : dialog?.remove
          ? "Remove this post?"
          : "Dismiss reports for this post?";
  const action =
    dialog?.type === "badge"
      ? "Save badge"
      : dialog?.type === "wall"
        ? "Turn off wall"
        : dialog?.remove
          ? "Remove post"
          : "Dismiss report";
  const danger = dialog?.type === "wall" || (dialog?.type === "moderate" && dialog.remove);

  return (
    <DetailPage title="Recognition settings" subtitle="Manage sharing, badges and reported posts.">
      <nav className="tl-wide rc-tabs" aria-label="Recognition settings">
        <Link href="/hr/recognition?tab=settings" aria-current={!reports ? "page" : undefined}>
          Settings
        </Link>
        <Link href={reportsUrl} aria-current={reports ? "page" : undefined}>
          Reports ({data.reportCount})
        </Link>
      </nav>
      {message && (
        <p role="status" className="tl-wide rc-info">
          {message}
        </p>
      )}
      {!dialog && error && (
        <p role="alert" className="tl-wide tl-error">
          {error}
        </p>
      )}
      <div className="tl-rail">
        {reports ? (
          <DetailCard title="Reported posts">
            {!posts.length && (
              <p>{data.reportCount ? "No reports on this page." : "No open reports."}</p>
            )}
            {posts.map((post) => (
              <article key={post.id} className="rc-report">
                <p className="rc-info">Reported for: {[...new Set(post.reasons)].join(", ")}</p>
                <RecognitionPreview
                  author={post.author}
                  recipients={post.recipients}
                  detail={`${date.format(new Date(post.createdAt))} · ${time.format(new Date(post.createdAt))} · Company wall`}
                  badge={data.badges.find((b) => b.id === post.badgeId)}
                  body={post.body}
                />
                <div className="ed-buttons">
                  <button
                    className="tl-outline"
                    onClick={() => open({ type: "moderate", id: post.id, remove: false })}
                  >
                    Dismiss report
                  </button>
                  <button
                    className="tl-outline ed-danger"
                    onClick={() => open({ type: "moderate", id: post.id, remove: true })}
                  >
                    Remove post
                  </button>
                </div>
              </article>
            ))}
            {(data.page > 1 || data.hasMore) && (
              <nav className="ed-buttons" aria-label="Report pages">
                {data.page > 1 && (
                  <Link className="tl-outline" href={`${reportsUrl}&page=${data.page - 1}`}>
                    Previous
                  </Link>
                )}
                <span>Page {data.page}</span>
                {data.hasMore && (
                  <Link className="tl-outline" href={`${reportsUrl}&page=${data.page + 1}`}>
                    Next
                  </Link>
                )}
              </nav>
            )}
          </DetailCard>
        ) : (
          <>
            <DetailCard title="Company wall">
              <div className="tl-head rc-wall">
                <p>Allow employees to share recognition with everyone in the organisation.</p>
                <button
                  role="switch"
                  className="rc-switch"
                  aria-label="Company wall"
                  aria-checked={data.wall}
                  disabled={busy}
                  onClick={() =>
                    data.wall
                      ? open({ type: "wall", enabled: false })
                      : save({ type: "wall", enabled: true })
                  }
                />
              </div>
              <p className="rc-info">
                Private is always the default. Existing private notes never appear on the wall.
              </p>
            </DetailCard>
            <DetailCard title="Recognition badges">
              {data.badges.map((badge) => (
                <button
                  key={badge.id}
                  className="wp-task rc-badge"
                  disabled={busy}
                  aria-label={`Edit ${badge.name}`}
                  onClick={() => open({ type: "badge", ...badge })}
                >
                  <BadgeIcon icon={badge.icon} />
                  {badge.name}
                  <ControlIcon name="edit" />
                </button>
              ))}
              <div className="ed-buttons">
                <button
                  className="tl-outline"
                  disabled={busy}
                  onClick={() => open({ type: "badge", name: "", icon: symbols[0] })}
                >
                  <ControlIcon name="plus" />
                  Add badge
                </button>
              </div>
            </DetailCard>
          </>
        )}
      </div>
      <div className="tl-rail">
        {!reports && (
          <DetailCard title="Moderation">
            <p>
              {data.reportCount
                ? `${data.reportCount} public ${data.reportCount === 1 ? "post" : "posts"} awaiting review.`
                : "No reports awaiting review."}
            </p>
            <div className="ed-buttons">
              <Link className="tl-outline" href={reportsUrl}>
                Review reports <ControlIcon name="next" />
              </Link>
            </div>
          </DetailCard>
        )}
        <DetailCard>
          <div className="rc-tip">
            <ControlIcon name={reports ? "shield" : "lock"} />
            <div>
              <b>{reports ? "Review public content" : "Privacy by default"}</b>
              <p className="ed-copy">
                {reports
                  ? "Removing a post hides it from the wall and histories. Private messages are not part of this queue."
                  : "HR manages the wall, not private conversations. Only public posts can be reported here."}
              </p>
            </div>
          </div>
        </DetailCard>
      </div>
      {dialog && (
        <TimeDialog title={title} busy={busy} close={() => open(null)}>
          <form
            className="rc-confirm"
            onSubmit={(event) => {
              event.preventDefault();
              void save(dialog);
            }}
          >
            {dialog.type === "badge" ? (
              <>
                <label className="rc-field">
                  Badge name
                  <input
                    required
                    maxLength={38}
                    disabled={busy}
                    value={dialog.name}
                    onChange={(event) => setDialog({ ...dialog, name: event.target.value })}
                  />
                </label>
                <div className="rc-choices rc-symbols" role="group" aria-label="Badge icon">
                  {symbols.map((icon) => (
                    <button
                      type="button"
                      key={icon}
                      aria-label={icon}
                      title={icon}
                      aria-pressed={icon === dialog.icon}
                      disabled={busy}
                      onClick={() => setDialog({ ...dialog, icon })}
                    >
                      <BadgeIcon icon={icon} />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="ed-copy">
                {dialog.type === "wall"
                  ? "Public posts will be hidden until the wall is turned back on. Private recognition stays available."
                  : dialog.remove
                    ? "This hides the post from the company wall and personal histories."
                    : "This closes all current reports for the post without removing it."}
              </p>
            )}
            {error && (
              <p role="alert" className="tl-error">
                {error}
              </p>
            )}
            <div className="rc-footer">
              <button
                type="button"
                className="tl-outline"
                disabled={busy}
                onClick={() => open(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`tl-primary${danger ? " ed-danger" : ""}`}
                disabled={busy}
              >
                {busy ? "Saving…" : action}
              </button>
            </div>
          </form>
        </TimeDialog>
      )}
    </DetailPage>
  );
}
