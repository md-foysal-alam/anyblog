import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  AtSign,
  Bell,
  CheckCheck,
  Clock,
  Heart,
  MessageCircle,
  Reply,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { notificationApi } from "../api/notifications.js";
import { buildPostPath, buildProfilePath } from "../api/postUrl.js";
import { getAvatarUrl } from "../utils/avatar.js";
import SmartLoader from "./SmartLoader.jsx";
import "../pages/Notifications/Notifications.css";

const PAGE_SIZE = 15;
const POLL_MS = 60000;

const TYPE_ICON = {
  reaction: Heart,
  comment: MessageCircle,
  reply: Reply,
  follow: UserPlus,
  tag: AtSign,
  reel_reaction: Heart,
  reel_comment: MessageCircle,
  group_invite: Users,
  group_join_request: UserPlus,
  group_request_approved: UserCheck,
  group_post_pending: Clock,
  group_post_approved: ShieldCheck,
};

const getActorName = (actor) =>
  actor?.displayName || actor?.username || "Someone";

function timeAgo(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "now";

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

// Follow -> actor profile. Group notifications -> group page. Everything else -> post.
function getHref(item) {
  if (item?.type === "follow") {
    return buildProfilePath(item.actor?.username) || "/";
  }

  if (item?.type?.startsWith("group_") && item?.group?.slug) {
    return `/groups/${encodeURIComponent(item.group.slug)}`;
  }

  if (item?.type?.startsWith("reel_") && item?.reel?.id) {
    return `/reels/${encodeURIComponent(item.reel.id)}`;
  }

  const postPath =
    buildPostPath(item?.post?.author?.username, item?.post?.slug) ?? "/";

  if (item?.type === "reaction" && item?.comment) {
    return `${postPath}#comments`;
  }

  return postPath;
}

function NotificationText({ item, actorProfileUrl, onNavigate }) {
  const actorName = getActorName(item?.actor);
  const name = actorProfileUrl ? (
    <Link
      to={actorProfileUrl}
      className="notif-actor-link"
      onClick={onNavigate}
    >
      <strong>{actorName}</strong>
    </Link>
  ) : (
    <strong>{actorName}</strong>
  );
  const title = item?.post?.title ? (
    <span className="notif-quote">{item.post.title}</span>
  ) : item?.type === "tag" ? (
    "a post"
  ) : (
    "your post"
  );
  const targetHref = getHref(item);

  let action;
  switch (item?.type) {
    case "reaction":
      action = item?.comment ? (
        <>liked your comment on {title}</>
      ) : (
        <>liked {title}</>
      );
      break;
    case "comment":
      action = <>commented on {title}</>;
      break;
    case "reply":
      action = <>replied to your comment on {title}</>;
      break;
    case "follow":
      action = <>started following you</>;
      break;
    case "tag":
      action = <>tagged you in {title}</>;
      break;
    case "reel_reaction":
      action = item?.reelComment ? (
        <>liked your comment on your reel</>
      ) : (
        <>liked your reel</>
      );
      break;
    case "reel_comment":
      action = <>commented on your reel</>;
      break;
    case "group_invite":
      action = <>invited you to join {item?.group?.name || "a group"}</>;
      break;
    case "group_join_request":
      action = <>requested to join {item?.group?.name || "your group"}</>;
      break;
    case "group_request_approved":
      action = <>approved your request to join {item?.group?.name || "the group"}</>;
      break;
    case "group_post_pending":
      action = <>has a post waiting for approval in {item?.group?.name || "the group"}</>;
      break;
    case "group_post_approved":
      action = <>approved your post in {item?.group?.name || "the group"}</>;
      break;
    default:
      action = <>sent you a notification</>;
  }

  return (
    <>
      {name}{" "}
      <Link
        to={targetHref}
        className="notif-target-link"
        onClick={onNavigate}
      >
        {action}
      </Link>
    </>
  );
}

function NotificationRow({ item, onOpen, onRemove }) {
  const Icon = TYPE_ICON[item.type] || Bell;
  const actorProfileUrl = buildProfilePath(item.actor?.username);
  const targetHref = getHref(item);
  const handleNavigate = () => onOpen(item);
  const avatar = (
    <>
      <img
        src={getAvatarUrl(item.actor)}
        alt=""
        className="notif-avatar-image"
        loading="lazy"
        decoding="async"
      />
      <span
        className={`notif-type notif-type-${item.type}`}
        aria-hidden="true"
      >
        <Icon />
      </span>
    </>
  );

  return (
    <li className={`notif-item ${item.read ? "" : "is-unread"}`}>
      <div className="notif-link">
        {actorProfileUrl ? (
          <Link
            to={actorProfileUrl}
            className="notif-avatar notif-avatar-link"
            onClick={handleNavigate}
            aria-label={`Visit ${getActorName(item.actor)}'s profile`}
            title={`View ${getActorName(item.actor)}'s profile`}
          >
            {avatar}
          </Link>
        ) : (
          <span className="notif-avatar">{avatar}</span>
        )}
        <span className="notif-content">
          <span className="notif-text">
            <NotificationText
              item={item}
              actorProfileUrl={actorProfileUrl}
              onNavigate={handleNavigate}
            />
          </span>
          {(item.comment?.preview || item.reelComment?.preview) && (
            <Link
              to={targetHref}
              className="notif-preview notif-target-link"
              onClick={handleNavigate}
            >
              {item.comment?.preview || item.reelComment?.preview}
            </Link>
          )}
          <Link
            to={targetHref}
            className="notif-time notif-target-link"
            onClick={handleNavigate}
          >
            {timeAgo(item.createdAt)}
            {!item.read && <span className="sr-only"> (unread)</span>}
          </Link>
        </span>
      </div>

      {!item.read && <span className="notif-dot" aria-hidden="true" />}

      <button
        type="button"
        className="notif-remove"
        onClick={() => onRemove(item)}
        aria-label="Delete notification"
        title="Delete notification"
      >
        <X aria-hidden="true" />
      </button>
    </li>
  );
}

// "All / Unread" pills, shared by the dropdown and the full page.
export function NotificationTabs({ filter, onChange }) {
  return (
    <div className="notif-tabs" role="group" aria-label="Filter notifications">
      {[
        ["all", "All"],
        ["unread", "Unread"],
      ].map(([value, label]) => (
        <button
          key={value}
          type="button"
          className={`notif-tab${filter === value ? " active" : ""}`}
          aria-pressed={filter === value}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// "New" (unread) and "Earlier" (read) groups.
export function NotificationGroups({ items, filter, onOpen, onRemove }) {
  const uid = useId();
  const fresh = items.filter((item) => !item.read);
  const earlier = filter === "unread" ? [] : items.filter((item) => item.read);

  if (fresh.length === 0 && earlier.length === 0) {
    return items.length > 0 ? (
      <div className="notif-state">
        <p className="notif-empty-title">No unread notifications</p>
        <p className="muted">You've seen everything for now.</p>
      </div>
    ) : null;
  }

  const group = (key, label, list) =>
    list.length > 0 && (
      <section className="notif-group" aria-labelledby={`${uid}-${key}`}>
        <h4 className="notif-group-title" id={`${uid}-${key}`}>
          {label}
        </h4>
        <ul className="notif-list">
          {list.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              onOpen={onOpen}
              onRemove={onRemove}
            />
          ))}
        </ul>
      </section>
    );

  return (
    <>
      {group("new", "New", fresh)}
      {group("earlier", "Earlier", earlier)}
    </>
  );
}

const mergeUnique = (current, incoming) => {
  const byId = new Map(current.map((item) => [item.id, item]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()];
};

export default function NotificationBell({ active = false }) {
  const { token } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  if (!token) {
    if (unread !== 0) setUnread(0);
    if (items.length !== 0) setItems([]);
  }

  const loadUnread = useCallback(async () => {
    if (!token) return;
    try {
      const data = await notificationApi.unreadCount(token);
      setUnread(Number(data?.unreadCount) || 0);
    } catch {
      // Keep the last successful count if a background refresh fails.
    }
  }, [token]);

  const loadFirstPage = useCallback(
    async ({ silent = false } = {}) => {
      if (!token) return;
      if (!silent) setLoading(true);
      setError("");

      try {
        const data = await notificationApi.list({ limit: PAGE_SIZE }, token);
        setItems(Array.isArray(data?.items) ? data.items : []);
        setNextCursor(data?.nextCursor ?? null);
      } catch (err) {
        setError(err.message || "Couldn't load notifications.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token]
  );

  // Refresh the badge periodically. When the panel is open, refresh its list
  // too, so a new comment can't update the badge but stay missing from the list.
  // Opening the panel re-runs this effect, which also refreshes the badge.
  useEffect(() => {
    if (!token) return undefined;

    const refresh = () => {
      if (document.hidden) return;
      loadUnread();
      if (open) loadFirstPage({ silent: true });
    };

    Promise.resolve().then(loadUnread);
    const timer = window.setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [token, open, loadUnread, loadFirstPage]);

  useEffect(() => {
    if (!open) return undefined;

    const closeOnPageScroll = () => setOpen(false);
    window.addEventListener("scroll", closeOnPageScroll, { passive: true });
    return () => window.removeEventListener("scroll", closeOnPageScroll);
  }, [open]);

  // Move focus into the panel when it opens so keyboard and screen-reader
  // users land inside it.
  useEffect(() => {
    if (open) panelRef.current?.focus({ preventScroll: true });
  }, [open]);

  const loadMore = async () => {
    if (!token || !nextCursor || loadingMore) return;

    setLoadingMore(true);
    setError("");
    try {
      const data = await notificationApi.list(
        { limit: PAGE_SIZE, before: nextCursor },
        token
      );
      setItems((current) =>
        mergeUnique(current, Array.isArray(data?.items) ? data.items : [])
      );
      setNextCursor(data?.nextCursor ?? null);
    } catch (err) {
      setError(err.message || "Couldn't load more notifications.");
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleOpen = () => {
    if (!open) loadFirstPage();
    setOpen((value) => !value);
  };

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event) => {
      if (
        !rootRef.current?.contains(event.target) &&
        !panelRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const markRead = async (item) => {
    setOpen(false);
    if (item.read) return;

    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id ? { ...entry, read: true } : entry
      )
    );
    setUnread((count) => Math.max(0, count - 1));

    try {
      await notificationApi.markRead(item.id, token);
    } catch {
      loadUnread();
      loadFirstPage({ silent: true });
    }
  };

  const markAllRead = async () => {
    if (unread === 0) return;

    setItems((current) => current.map((entry) => ({ ...entry, read: true })));
    setUnread(0);
    try {
      await notificationApi.markAllRead(token);
    } catch {
      loadUnread();
      loadFirstPage({ silent: true });
    }
  };

  const remove = async (item) => {
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    if (!item.read) setUnread((count) => Math.max(0, count - 1));

    try {
      await notificationApi.remove(item.id, token);
    } catch {
      loadUnread();
      loadFirstPage({ silent: true });
    }
  };

  const badge = unread > 99 ? "99+" : String(unread);
  const panel = open && (
    <div
      ref={panelRef}
      className="notif-panel notif-panel-bottom-navigation"
      role="dialog"
      aria-label="Notifications"
      tabIndex={-1}
    >
      <div className="notif-head">
        <h3 className="notif-title">Notifications</h3>
        <button
          type="button"
          className="link-btn notif-mark-all"
          onClick={markAllRead}
          disabled={unread === 0}
        >
          <CheckCheck aria-hidden="true" />
          Mark all as read
        </button>
      </div>

      <NotificationTabs filter={filter} onChange={setFilter} />

      <div className="notif-body">
        {loading && items.length === 0 && (
          <SmartLoader
            variant="notifications"
            label="Loading notifications…"
          />
        )}

        {!loading && error && items.length === 0 && (
          <div className="notif-state">
            <p className="alert alert-error">{error}</p>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => loadFirstPage()}
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="notif-state">
            <p className="notif-empty-title">You're all caught up</p>
            <p className="muted">
              Likes, comments, replies, tags, and new followers will show up here.
            </p>
          </div>
        )}

        <NotificationGroups
          items={items}
          filter={filter}
          onOpen={markRead}
          onRemove={remove}
        />

        {items.length > 0 && error && (
          <p className="alert alert-error notif-inline-error">{error}</p>
        )}

        {nextCursor && (
          <div className="notif-more">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={loadMore}
              disabled={loadingMore}
            >
              {loadingMore ? "Loading…" : "See previous notifications"}
            </button>
          </div>
        )}
      </div>

      <Link
        to="/notifications"
        className="notif-see-all"
        onClick={() => setOpen(false)}
      >
        See all notifications
      </Link>
    </div>
  );

  return (
    <div className="notif" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`bottom-navigation-item notif-trigger${active ? " active" : ""}`}
        onClick={toggleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        title="Notifications"
        aria-current={active ? "page" : undefined}
      >
        <span className="notif-icon-wrap">
          <Bell aria-hidden="true" />
          {unread > 0 && (
            <span className="notif-badge" aria-hidden="true">
              {badge}
            </span>
          )}
        </span>
        <span>Check</span>
      </button>
      {panel && createPortal(panel, document.body)}
    </div>
  );
}