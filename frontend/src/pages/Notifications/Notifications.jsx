import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCheck } from "lucide-react";
import Header from "../../Components/Header.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import SmartLoader from "../../Components/SmartLoader.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { notificationApi } from "../../api/notifications.js";
import usePageMeta from "../../hooks/usePageMeta.js";
import {
  NotificationGroups,
  NotificationTabs,
} from "../../Components/NotificationBell.jsx";
import "./Notifications.css";

const PAGE_SIZE = 20;

const mergeUnique = (current, incoming) => {
  const byId = new Map(current.map((item) => [item.id, item]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()];
};

export default function Notifications() {
  usePageMeta({
    title: "Notifications",
    description: "Your reactions, comments, follows, group activity, and mentions on anyBlog.",
    path: "/notifications",
    noindex: true,
  });

  const { token } = useAuth();
  const [items, setItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const requestIdRef = useRef(0);

  const hasUnread = items.some((item) => !item.read);

  const loadFirstPage = useCallback(async () => {
    const requestId = ++requestIdRef.current;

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
      if (requestId !== requestIdRef.current) return;
      setItems(Array.isArray(data?.items) ? data.items : []);
      setNextCursor(data?.nextCursor ?? null);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(err.message || "Couldn't load notifications.");
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadFirstPage();
    });
    // Invalidate any in-flight page request when the token changes or the
    // page unmounts so an older response can't overwrite the current state.
    return () => {
      active = false;
      requestIdRef.current += 1;
    };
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
      <main className="container notif-main">
        <section className="card wide notif-page">
          <div className="split notif-page-head">
            <h1>Notifications</h1>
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

          <NotificationTabs filter={filter} onChange={setFilter} />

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
                Likes, comments, replies, tags, group activity, and new followers will show up here.
              </p>
            </div>
          )}

          {items.length > 0 && (
            <div className="notif-groups">
              <NotificationGroups
                items={items}
                filter={filter}
                onOpen={markRead}
                onRemove={remove}
              />
            </div>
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
                {loadingMore ? "Loading…" : "See previous notifications"}
              </button>
            </div>
          )}
        </section>
      </main>
    </>
  );
}