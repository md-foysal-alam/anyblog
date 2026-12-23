import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { discussApi } from "../api/discuss.js";
import { NAV_ITEMS } from "../pages/Feed/constants.js";
import "./BottomNavigation.css";

const NotificationBell = lazy(() => import("./NotificationBell.jsx"));
const DISCUSS_UNREAD_POLL_MS = 30000;

export default function BottomNavigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const { account, token } = useAuth();
  const sort = new URLSearchParams(location.search).get("sort");
  const isFeed = location.pathname === "/";
  const isDiscussPage =
    location.pathname === "/discuss" ||
    location.pathname.startsWith("/discuss/");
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

  // Lightweight background socket so the Discuss badge updates immediately
  // even while the user is on another page. The Discuss page opens its own
  // real-time socket, so skip the duplicate connection while it is mounted.
  useEffect(() => {
    if (!token || !account || isDiscussPage) {
      return undefined;
    }

    let cancelled = false;
    let attempts = 0;
    let retryTimer = null;
    let socket = null;

    const connect = () => {
      if (cancelled) return;
      socket = new WebSocket(discussApi.socketUrl(token));

      socket.onopen = () => {
        attempts = 0;
        try {
          socket.send(JSON.stringify({ type: "message:delivered" }));
        } catch {
          /* delivered can be retried on reconnect */
        }
      };

      socket.onmessage = (event) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(event.data);
          if (payload?.type === "message:new" && payload.data) {
            if (payload.data.senderId !== account.id) {
              try {
                socket.send(
                  JSON.stringify({
                    type: "message:delivered",
                    conversationId: payload.data.conversationId,
                    messageId: payload.data.id,
                  })
                );
              } catch {
                /* ignore; reconnect handles pending delivery */
              }
              scheduleRefresh();
            }
          } else if (
            payload?.type === "conversation:read" &&
            payload.data?.readerId === account.id
          ) {
            scheduleRefresh();
          }
        } catch {
          /* ignore malformed frames */
        }
      };

      socket.onclose = () => {
        if (cancelled) return;
        const delay = Math.min(1000 * 2 ** attempts, 15000);
        attempts += 1;
        retryTimer = setTimeout(connect, delay);
      };

      socket.onerror = () => {
        try {
          socket.close();
        } catch {
          /* close handler drives reconnect */
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (socket) {
        socket.onclose = null;
        try {
          socket.close();
        } catch {
          /* already closed */
        }
      }
    };
  }, [token, account, scheduleRefresh, location.pathname, isDiscussPage]);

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
            onClick={() =>
              navigate(
                path ||
                  to ||
                  `/?sort=${encodeURIComponent(sortBy)}`
              )
            }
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
