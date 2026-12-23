import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useDiscussSocketContext } from "../context/DiscussSocketContext.jsx";
import { discussApi } from "../api/discuss.js";
import { preloadDiscuss } from "../routes/discussLoader.js";
import { NAV_ITEMS } from "../pages/Feed/constants.js";
import "./BottomNavigation.css";

const NotificationBell = lazy(() => import("./NotificationBell.jsx"));
const DISCUSS_UNREAD_POLL_MS = 60000;

export default function BottomNavigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const { account, token } = useAuth();
  const { subscribe: subscribeDiscussEvents } = useDiscussSocketContext();
  const sort = new URLSearchParams(location.search).get("sort");
  const isFeed = location.pathname === "/";
  const isReelsPage =
    location.pathname === "/reels" ||
    location.pathname.startsWith("/reels/");
  const notificationsActive = location.pathname === "/notifications";
  const itemCount = NAV_ITEMS.length + (account ? 1 : 0);
  const [discussUnread, setDiscussUnread] = useState(0);
  const refreshTimerRef = useRef(null);

  const refreshUnread = useCallback(async () => {
    if (!token) return;
    try {
      const data = await discussApi.getUnreadCount(token);
      setDiscussUnread(Math.max(0, Number(data?.unreadCount) || 0));
    } catch {
      /* keep the last known badge count */
    }
  }, [token]);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      refreshUnread();
    }, 120);
  }, [refreshUnread]);

  // Initial count, periodic fallback and updates pushed by the Discuss page.
  useEffect(() => {
    if (!token || !account) {
      return undefined;
    }

    refreshUnread();
    const poll = setInterval(refreshUnread, DISCUSS_UNREAD_POLL_MS);

    const handleUnreadEvent = (event) => {
      const count = event?.detail?.count;
      if (typeof count === "number") {
        setDiscussUnread(Math.max(0, count));
      } else {
        scheduleRefresh();
      }
    };
    const handleVisible = () => {
      if (document.visibilityState === "visible") refreshUnread();
    };

    window.addEventListener("anyblog:discuss-unread", handleUnreadEvent);
    document.addEventListener("visibilitychange", handleVisible);

    return () => {
      clearInterval(poll);
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      window.removeEventListener("anyblog:discuss-unread", handleUnreadEvent);
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [token, account, refreshUnread, scheduleRefresh]);

  // The app-wide socket stays connected across routes, so the badge updates
  // from pushed events instead of opening its own per-page connection.
  useEffect(() => {
    if (!token || !account) return undefined;

    return subscribeDiscussEvents((payload) => {
      const { type, data } = payload ?? {};
      if (type === "message:new" && data) {
        if (data.senderId !== account.id) scheduleRefresh();
      } else if (
        type === "conversation:read" &&
        data?.readerId === account.id
      ) {
        scheduleRefresh();
      } else if (
        type === "conversation:removed" ||
        type === "conversation:new"
      ) {
        scheduleRefresh();
      } else if (type === "socket:reconnected") {
        scheduleRefresh();
      }
    });
  }, [token, account, subscribeDiscussEvents, scheduleRefresh]);

  if (isReelsPage) return null;

  return (
    <nav
      className="bottom-navigation"
      aria-label="Main navigation"
      style={{ "--bottom-navigation-item-count": itemCount }}
    >
      {NAV_ITEMS.map(({ to, path, sortBy, label, Icon }) => {
        const isPageDestination = Boolean(to || path);
        const isDiscussItem = path === "/discuss";
        const active = path
          ? location.pathname === path ||
            location.pathname.startsWith(`${path}/`)
          : to
            ? isFeed && !sort
            : isFeed && sort === sortBy;
        const showDiscussBadge =
          isDiscussItem && Boolean(account) && discussUnread > 0;
        const className = `bottom-navigation-item${active ? " active" : ""}`;

        return (
          <button
            key={label}
            type="button"
            className={className}
            onClick={() => {
              // The Discuss nav icon always lands on the most recent chat,
              // even if the workspace was left on the conversation list or on
              // an older chat.
              if (isDiscussItem) {
                navigate("/discuss", {
                  state: { autoOpen: true },
                  replace: active,
                });
                return;
              }
              navigate(
                path ||
                  to ||
                  `/?sort=${encodeURIComponent(sortBy)}`
              );
            }}
            onPointerEnter={isDiscussItem ? preloadDiscuss : undefined}
            onFocus={isDiscussItem ? preloadDiscuss : undefined}
            aria-current={
              isPageDestination && active ? "page" : undefined
            }
            aria-pressed={!isPageDestination ? active : undefined}
            aria-label={
              showDiscussBadge
                ? `${label}, ${discussUnread} unread message${
                    discussUnread === 1 ? "" : "s"
                  }`
                : label
            }
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
            {showDiscussBadge && (
              <span className="bottom-navigation-badge" aria-hidden="true">
                {discussUnread > 99 ? "99+" : discussUnread}
              </span>
            )}
          </button>
        );
      })}
      {account && (
        <Suspense fallback={null}>
          <NotificationBell active={notificationsActive} />
        </Suspense>
      )}
    </nav>
  );
}
