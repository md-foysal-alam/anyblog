import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCheck, X } from "lucide-react";
import Header from "../../Components/Header.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import SmartLoader from "../../Components/SmartLoader.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { notificationApi } from "../../api/notifications.js";
import {
  NotificationText,
  TYPE_ICON,
  getAvatarUrl,
  getHref,
  timeAgo,
} from "../../Components/NotificationBell.jsx";
import "./Notifications.css";

const PAGE_SIZE = 20;

const mergeUnique = (current, incoming) => {
  const byId = new Map(current.map((item) => [item.id, item]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()];
};

export default function Notifications() {
  const { token } = useAuth();
  const [items, setItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const hasUnread = items.some((item) => !item.read);

  const loadFirstPage = useCallback(async () => {
    if (!token) {
      setItems([]);
      setNextCursor(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const data = await notificationApi.list({ limit: PAGE_SIZE }, token);
      setItems(Array.isArray(data?.items) ? data.items : []);
      setNextCursor(data?.nextCursor ?? null);
    } catch (err) {
      setError(err.message || "Couldn't load notifications.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadFirstPage();
  }, [loadFirstPage]);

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

  const markRead = async (item) => {
    if (item.read) return;

    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id ? { ...entry, read: true } : entry
      )
    );

    try {
      await notificationApi.markRead(item.id, token);
    } catch {
      loadFirstPage();
    }
  };

  const markAllRead = async () => {
    if (!hasUnread) return;

    setItems((current) => current.map((entry) => ({ ...entry, read: true })));
    try {
      await notificationApi.markAllRead(token);
    } catch {
      loadFirstPage();
    }
  };

  const remove = async (item) => {
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    try {
      await notificationApi.remove(item.id, token);
    } catch {
      loadFirstPage();
    }
  };

  return (
    <>
      <Header hideOnScroll />
      <main className="container">
        <section className="card wide notif-page">
          <div className="split notif-page-head">
            <h2>Notifications</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={markAllRead}
              disabled={!hasUnread}
            >
              <CheckCheck size={16} aria-hidden="true" />
              Mark all as read
            </button>
          </div>

          {loading && items.length === 0 && (
            <SmartLoader
              variant="notifications"
              label="Loading notifications…"
            />
          )}
          {loading && items.length > 0 && (
            <PageLoader label="Refreshing notifications…" />
          )}

          {!loading && error && items.length === 0 && (
            <div className="notif-state">
              <p className="alert alert-error">{error}</p>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={loadFirstPage}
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
                          {!item.read && <span className="sr-only"> (unread)</span>}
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
        </section>
      </main>
    </>
  );
}
