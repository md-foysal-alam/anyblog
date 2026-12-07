import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  Bell,
  CheckCheck,
  Heart,
  MessageCircle,
  Reply,
  UserPlus,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { notificationApi } from "../api/notifications.js";
import SmartLoader from "./SmartLoader.jsx";
import "../pages/Notifications/Notifications.css";

const PAGE_SIZE = 15;
const POLL_MS = 15000;

export const TYPE_ICON = {
  reaction: Heart,
  comment: MessageCircle,
  reply: Reply,
  follow: UserPlus,
};

export const getAvatarUrl = (user) =>
  user?.avatarUrl ||
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    user?.displayName || user?.username || "user"
  )}&background=af6a51&color=fff`;

const getActorName = (actor) =>
  actor?.displayName || actor?.username || "Someone";

export function timeAgo(value) {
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

export function getHref(item) {
  if (item?.type === "follow") {
    return item.actor?.username
      ? `/user/${encodeURIComponent(item.actor.username)}`
      : "/";
  }

  const username = item?.post?.author?.username;
  const slug = item?.post?.slug;
  return username && slug
    ? `/${encodeURIComponent(username)}/${encodeURIComponent(slug)}`
    : "/";
}

export function NotificationText({ item }) {
  const name = <strong>{getActorName(item?.actor)}</strong>;
  const title = item?.post?.title ? (
    <span className="notif-quote">{item.post.title}</span>
  ) : (
    "your post"
  );

  switch (item?.type) {
    case "reaction":
      return <>{name} liked {title}</>;
    case "comment":
      return <>{name} commented on {title}</>;
    case "reply":
      return <>{name} replied to your comment on {title}</>;
    case "follow":
      return <>{name} started following you</>;
    default:
      return <>{name} sent you a notification</>;
  }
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
  const rootRef = useRef(null);
  const panelRef = useRef(null);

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

  // Refresh the badge periodically. When the dropdown is open, refresh its
  // actual list too; otherwise a new comment could update the badge but remain
  // invisible in the already-open panel.
  useEffect(() => {
    if (!token) {
      setUnread(0);
      setItems([]);
      return undefined;
    }

    const refresh = () => {
      if (document.hidden) return;
      loadUnread();
      if (open) loadFirstPage({ silent: true });
    };

    loadUnread();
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
    if (!open) {
      loadFirstPage();
      loadUnread();
    }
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
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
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
              Likes, comments, replies, and new followers will show up here.
            </p>
          </div>
        )}

        {items.length > 0 && (
          <ul className="notif-list">
            {items.map((item) => {
              const Icon = TYPE_ICON[item.type] || Bell;
              return (
                <li
                  key={item.id}
                  className={`notif-item ${item.read ? "" : "is-unread"}`}
                >
                  <Link
                    to={getHref(item)}
                    className="notif-link"
                    onClick={() => markRead(item)}
                  >
                    <span className="notif-avatar">
                      <img
                        src={getAvatarUrl(item.actor)}
                        alt=""
                        className="notif-avatar-image"
                      />
                      <span
                        className={`notif-type notif-type-${item.type}`}
                        aria-hidden="true"
                      >
                        <Icon />
                      </span>
                    </span>
                    <span className="notif-content">
                      <span className="notif-text">
                        <NotificationText item={item} />
                      </span>
                      {item.comment?.preview && (
                        <span className="notif-preview">
                          {item.comment.preview}
                        </span>
                      )}
                      <span className="notif-time">
                        {timeAgo(item.createdAt)}
                        {!item.read && (
                          <span className="sr-only"> (unread)</span>
                        )}
                      </span>
                    </span>
                  </Link>

                  <button
                    type="button"
                    className="notif-remove"
                    onClick={() => remove(item)}
                    aria-label="Delete notification"
                    title="Delete notification"
                  >
                    <X />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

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
              {loadingMore ? "Loading…" : "Load older"}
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
          <Bell />
          {unread > 0 && (
            <span className="notif-badge" aria-hidden="true">
              {badge}
            </span>
          )}
        </span>
        <span>Notifications</span>
      </button>
      {panel && createPortal(panel, document.body)}
    </div>
  );
}
