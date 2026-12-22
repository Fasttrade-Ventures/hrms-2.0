"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { recognitionAction } from "@/lib/recognition/actions";
import {
  reportReasons,
  type Badge,
  type Person,
  type RecognitionData,
  type RecognitionPost,
} from "@/lib/recognition/types";
import { DetailCard, DetailPage } from "../employee/detail";
import { TimeDialog } from "../employee/time-leave";
import { ChevronRight } from "../portal/product-icons";
import { GiveRecognition } from "./give-recognition";
import { BadgeIcon, PersonAvatar } from "./recognition-icons";
import "./recognition-view.css";

const tabs = { team: "My team", wall: "Company wall", received: "Received", sent: "Sent" };
type Tab = keyof typeof tabs;

function url(data: RecognitionData, tab: Tab, badge = "", page = 1) {
  const query = new URLSearchParams({ tab });
  if (badge) query.set("badge", badge);
  query.set("page", String(page));
  return `/${data.portal}/recognition?${query}`;
}

function dateLabeler(timeZone: string) {
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone });
  const today = day.format(new Date());
  const yesterday = new Date(`${today}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const previous = yesterday.toISOString().slice(0, 10);
  const short = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" });
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
  return (value: string) => {
    const date = new Date(value);
    const key = day.format(date);
    const label = key === today ? "Today" : key === previous ? "Yesterday" : short.format(date);
    return `${label} · ${time.format(date)}`;
  };
}

const paths = {
  give: "M2 14l7 7m-6-6 5-5h5a2 2 0 0 1 0 4h-3m5-1 4-2a2 2 0 0 1 2 3l-6 4H9l-1 2M15 9l-4-4a2.5 2.5 0 0 1 4-3 2.5 2.5 0 0 1 4 3z",
  heart: "M12 21 3.8 13A5.8 5.8 0 0 1 12 4.8 5.8 5.8 0 0 1 20.2 13Z",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 15v1",
  team: "M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM16 3a4 4 0 0 1 0 8m2 4a4 4 0 0 1 4 4v2",
  filter: "M3 5h5m4 0h9M3 12h11m4 0h3M3 19h3m4 0h11M10 3v4m6 3v4m-8 3v4",
  more: "M5 12h.1M12 12h.1M19 12h.1",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "more" ? 3.4 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

function Medal() {
  return (
    <svg className="rv-medal" viewBox="0 0 160 146" fill="none" aria-hidden="true">
      <g transform="rotate(12 84 76)">
        <path fill="#236343" d="M53 68 38 136l24-11 14 15 11-62 11 62 13-16 24 9-24-70Z" />
        <path stroke="#74a87a" strokeWidth="6" d="m66 84-9 31m46-31 10 31" />
        <path
          fill="#db9831"
          d="M85 12l13 6 14-1 7 12 12 8-1 15 6 13-9 12-3 14-15 5-10 10-15-3-14 3-11-10-14-5-4-14-9-12 6-14-1-14 13-8 6-12 15 1Z"
        />
        <circle cx="84" cy="57" r="41" fill="#fbce73" />
        <circle cx="84" cy="57" r="33" stroke="#fdf0bb" strokeWidth="2" />
        <path fill="#a7681f" d="m84 32 8 16 18 3-13 13 3 18-16-9-16 9 3-18-13-13 18-3Z" />
        <path fill="#fff5cc" d="m84 29 8 16 18 3-13 13 3 18-16-9-16 9 3-18-13-13 18-3Z" />
      </g>
      <path
        d="M15 36h15m-7-8v16m108 46h17m-9-9v18M8 83h9m-4-5v10"
        stroke="#62966b"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="135" cy="30" r="4" fill="#eab249" />
      <circle cx="25" cy="103" r="4" fill="#eab249" />
    </svg>
  );
}

function Post({
  post,
  badge,
  stamp,
  viewer,
}: {
  post: RecognitionPost;
  badge?: Badge;
  stamp: string;
  viewer: Person | null;
}) {
  const [pending, start] = useTransition();
  const [reporting, setReporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function submit(reason?: string) {
    setError("");
    setNotice("");
    start(async () => {
      try {
        const result = await recognitionAction(
          reason
            ? { type: "report", id: post.id, reason }
            : { type: "react", id: post.id, liked: !post.liked },
        );
        if (result.error) setError(result.error);
        else if (reason) {
          setReporting(false);
          setNotice(result.success || "Report sent to HR for review.");
        }
      } catch {
        setError("Couldn’t save your response. Please try again.");
      }
    });
  }

  return (
    <article className="rv-post">
      <div className="rv-who">
        <PersonAvatar person={post.author} />
        <div>
          <b>{post.author.name}</b> <span>recognised</span>{" "}
          <b>{post.recipients.map((p) => p.name).join(" & ")}</b>
          <small>
            <time dateTime={post.createdAt}>{stamp}</time> ·{" "}
            {post.isPublic ? "Company wall" : "Private"}
            {post.manager && " · Manager"}
          </small>
        </div>
        {post.isPublic &&
          viewer &&
          viewer.id !== post.author.id &&
          (post.reported ? (
            <small>Reported</small>
          ) : (
            <button
              type="button"
              aria-label="Report post"
              title="Report post"
              disabled={pending}
              onClick={() => {
                setError("");
                setReporting(true);
              }}
            >
              <Icon name="more" />
            </button>
          ))}
      </div>
      <div className="rv-praise" data-icon={badge?.icon}>
        {badge && <BadgeIcon icon={badge.icon} />}
        <div>
          {badge && <b>{badge.name}</b>}
          <p>{post.body}</p>
        </div>
      </div>
      {post.isPublic && (
        <button
          className="rv-react"
          type="button"
          aria-pressed={post.liked}
          disabled={pending || !viewer}
          onClick={() => submit()}
        >
          <Icon name="heart" /> {post.likes}{" "}
          <span>{post.liked ? "Appreciated" : "Appreciate"}</span>
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
      {!reporting && error && (
        <p className="tl-error" role="alert">
          {error}
        </p>
      )}
      {reporting && (
        <TimeDialog
          title="Report this post?"
          busy={pending}
          close={() => {
            setError("");
            setReporting(false);
          }}
        >
          <p>HR will review the public post.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit(String(new FormData(event.currentTarget).get("reason")));
            }}
          >
            <label className="rv-reason">
              Reason
              <select name="reason" disabled={pending} required>
                {reportReasons.map((reason) => (
                  <option key={reason}>{reason}</option>
                ))}
              </select>
            </label>
            {error && (
              <p className="tl-error" role="alert">
                {error}
              </p>
            )}
            <div className="ed-buttons">
              <button
                type="button"
                className="tl-outline"
                disabled={pending}
                onClick={() => {
                  setError("");
                  setReporting(false);
                }}
              >
                Cancel
              </button>
              <button className="tl-primary" disabled={pending}>
                {pending ? "Sending…" : "Send report"}
              </button>
            </div>
          </form>
        </TimeDialog>
      )}
    </article>
  );
}

function Summary({ data, team }: { data: RecognitionData; team: boolean }) {
  const collection = data.collection.flatMap(({ badgeId, count }) => {
    const badge = data.badges.find((b) => b.id === badgeId);
    return badge ? [{ badge, count }] : [];
  });
  return (
    <div className="tl-rail rv-summary">
      {team ? (
        <DetailCard highlight>
          <h2>{data.monthLabel} check-in</h2>
          <div className="ed-metric">
            {data.team.filter((p) => p.thisMonth).length} of {data.team.length}
          </div>
          <p>Direct reports with visible recognition this month.</p>
        </DetailCard>
      ) : (
        <>
          <DetailCard highlight>
            <div className="rv-overview">
              <h2>My recognition</h2>
              <small>{data.monthLabel}</small>
            </div>
            <Medal />
            <div className="rv-counts">
              <div>
                <strong>{data.received}</strong>Received
              </div>
              <div>
                <strong>{data.sent}</strong>Sent
              </div>
            </div>
          </DetailCard>
          <DetailCard title="My badges">
            {collection.map(({ badge, count }) => (
              <Link className="rv-badge" key={badge.id} href={url(data, "received", badge.id)}>
                <BadgeIcon icon={badge.icon} />
                <span>{badge.name}</span>
                <small>× {count}</small>
                <ChevronRight />
              </Link>
            ))}
            {!collection.length && <p>Your first badge will appear here.</p>}
          </DetailCard>
        </>
      )}
      <DetailCard>
        <div className="rv-tip">
          <Icon name={team ? "team" : "lock"} />
          <div>
            <b>{team ? "For your next one-to-one" : "Who can see my note?"}</b>
            <p>
              {team
                ? "Ask about work that may have gone unnoticed. Recognition counts are not performance scores."
                : data.wall
                  ? "Private notes stay between you and the recipient. Choose Company wall to share with everyone in your organisation."
                  : "Only you and the recipient can see a private note. The company wall is off."}
            </p>
          </div>
        </div>
      </DetailCard>
    </div>
  );
}

export function RecognitionView({
  data,
  compose = false,
}: {
  data: RecognitionData;
  compose?: boolean;
}) {
  const router = useRouter();
  const [pending, navigate] = useTransition();
  const [draft, setDraft] = useState<{ recipient?: Person } | null>(compose ? {} : null);
  const [message, setMessage] = useState("");
  const { portal, tab, page, filter, noteId } = data;
  const manager = portal === "manager";
  const team = tab === "team";
  const scope = `${portal}:${tab}:${filter}:${page}:${noteId}`;
  const [previous, setPrevious] = useState(scope);
  if (previous !== scope) {
    setPrevious(scope);
    setDraft(null);
    if (tab !== "sent" || page !== 1 || filter || noteId) setMessage("");
  }
  if (
    portal === "hr" ||
    tab === "reports" ||
    tab === "settings" ||
    (team && !manager) ||
    (tab === "wall" && !data.wall)
  )
    return null;

  const stamp = dateLabeler(data.timeZone);
  const posts = data.posts.filter((post) => data.wall || !post.isPublic);
  const available = (Object.keys(tabs) as Tab[]).filter(
    (t) => (t !== "team" || manager) && (t !== "wall" || data.wall),
  );
  return (
    <div className="recognition-view">
      <DetailPage
        title="Recognition"
        subtitle={
          manager
            ? "Recognise the contributions of your direct reports."
            : "Thank a colleague for something that made a difference."
        }
        action={
          <button
            className="tl-primary"
            type="button"
            disabled={!data.viewer || pending}
            onClick={() => setDraft({})}
          >
            <Icon name="give" /> Give recognition
          </button>
        }
      >
        <nav aria-label="Recognition" className="tl-wide rv-tabs">
          {available.map((t) => (
            <Link key={t} href={url(data, t)} aria-current={t === tab ? "page" : undefined}>
              {tabs[t]}
            </Link>
          ))}
        </nav>
        {message && tab === "sent" && (
          <div role="status" className="tl-wide rv-notice">
            {message}
          </div>
        )}
        <div key={scope} className="tl-rail rv-main" aria-busy={pending}>
          {team && !noteId && (
            <DetailCard title="My direct reports">
              <p>
                {data.wall
                  ? "Public recognition and notes you sent."
                  : "Only notes you sent are visible."}{" "}
                Private notes from others aren’t shown.
              </p>
              {data.team.map((person) => (
                <div className="rv-member" key={person.id}>
                  <PersonAvatar person={person} />
                  <div>
                    <b>{person.name}</b>
                    <small>
                      {person.lastAt
                        ? `Last recognised ${stamp(person.lastAt)}`
                        : "No visible notes"}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="tl-outline"
                    disabled={!data.viewer || pending}
                    onClick={() => setDraft({ recipient: person })}
                  >
                    <Icon name="give" /> Recognise
                  </button>
                </div>
              ))}
              {!data.team.length && <p className="rv-empty">No direct reports.</p>}
            </DetailCard>
          )}
          <DetailCard>
            <div className="tl-head rv-feedhead">
              <h2>
                {noteId
                  ? "Recognition note"
                  : team
                    ? "Recent team recognition"
                    : tab === "wall"
                      ? "Latest recognition"
                      : `${tabs[tab]} notes`}
              </h2>
              {noteId ? (
                <Link className="tl-link" href={url(data, tab)}>
                  Back to {tabs[tab]}
                </Link>
              ) : (
                (!team || filter) && (
                  <label className="tl-filter">
                    <Icon name="filter" />
                    <select
                      aria-label="Filter by badge"
                      value={filter}
                      disabled={pending}
                      onChange={(event) => {
                        const href = url(data, tab, event.target.value);
                        navigate(() => router.push(href, { scroll: false }));
                      }}
                    >
                      <option value="">All badges</option>
                      {data.badges.map((badge) => (
                        <option value={badge.id} key={badge.id}>
                          {badge.name}
                        </option>
                      ))}
                    </select>
                    <ChevronRight className="rotate-90" />
                  </label>
                )
              )}
            </div>
            {posts.map((post) => (
              <Post
                key={post.id}
                post={post}
                viewer={data.viewer}
                badge={data.badges.find((b) => b.id === post.badgeId)}
                stamp={stamp(post.createdAt)}
              />
            ))}
            {!posts.length && (
              <p className="rv-empty">
                {noteId
                  ? "This note is unavailable."
                  : filter
                    ? "No notes with this badge."
                    : "No notes here yet."}
              </p>
            )}
            {!noteId && (page > 1 || data.hasMore) && (
              <nav className="rv-pages" aria-label="Recognition pages">
                {page > 1 && (
                  <Link className="tl-link" href={url(data, tab, filter, page - 1)}>
                    Previous
                  </Link>
                )}
                <small>Page {page}</small>
                {data.hasMore && (
                  <Link className="tl-link" href={url(data, tab, filter, page + 1)}>
                    Next
                  </Link>
                )}
              </nav>
            )}
          </DetailCard>
        </div>
        <Summary data={data} team={team} />
        {draft && (
          <GiveRecognition
            data={data}
            recipient={draft.recipient}
            onClose={() => setDraft(null)}
            onSent={(feedback) => {
              setDraft(null);
              setMessage(feedback);
              navigate(() => router.push(url(data, "sent")));
            }}
          />
        )}
      </DetailPage>
    </div>
  );
}
