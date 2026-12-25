
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext.jsx";
import { useDiscussSocketContext } from "../context/DiscussSocketContext.jsx";

import { discussApi } from "../api/discuss.js";
import { preloadDiscuss } from "../routes/discussLoader.js";
import useScrollAutoHide from "../hooks/useScrollAutoHide.js";

import { NAV_ITEMS } from "../pages/Feed/constants.js";

import "./BottomNavigation.css";

const NotificationBell = lazy(
  () => import("./NotificationBell.jsx")
);

const DISCUSS_UNREAD_POLL_MS = 60000;
const DISCUSS_REFRESH_DELAY_MS = 120;

export default function BottomNavigation() {
  const location = useLocation();
  const navigate = useNavigate();

  const { account, token } = useAuth();

  const {
    subscribe: subscribeDiscussEvents,
  } = useDiscussSocketContext();

  const [discussUnread, setDiscussUnread] = useState(0);

  if ((!token || !account) && discussUnread !== 0) {
    setDiscussUnread(0);
  }

  const refreshTimerRef = useRef(null);

  // ============================================================
  // ROUTE INFORMATION
  // ============================================================

  const sort = new URLSearchParams(location.search).get("sort");

  const isFeed = location.pathname === "/";

  const isReelsPage =
    location.pathname === "/reels" ||
    location.pathname.startsWith("/reels/");

  const { isHidden: navHidden, reveal: revealNav } = useScrollAutoHide({
    enabled: !isReelsPage,
    resetKey: location.pathname,
  });

  const notificationsActive =
    location.pathname === "/notifications";

  const itemCount =
    NAV_ITEMS.length + (account ? 1 : 0);

  // ============================================================
  // DISCUSS — FETCH UNREAD COUNT
  // ============================================================

  const refreshUnread = useCallback(async () => {
    if (!token) return;

    try {
      const data = await discussApi.getUnreadCount(token);

      setDiscussUnread(
        Math.max(0, Number(data?.unreadCount) || 0)
      );
    } catch {
      // Preserve the last known unread count.
    }
  }, [token]);

  // ============================================================
  // DISCUSS — DEBOUNCED REFRESH
  // ============================================================

  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }

    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      refreshUnread();
    }, DISCUSS_REFRESH_DELAY_MS);
  }, [refreshUnread]);

  // ============================================================
  // DISCUSS — INITIAL LOAD, POLLING AND VISIBILITY
  // ============================================================

  useEffect(() => {
    if (!token || !account) {
      return undefined;
    }

    Promise.resolve().then(refreshUnread);

    const poll = setInterval(
      refreshUnread,
      DISCUSS_UNREAD_POLL_MS
    );

    const handleUnreadEvent = (event) => {
      const count = event?.detail?.count;

      if (typeof count === "number") {
        setDiscussUnread(Math.max(0, count));
      } else {
        scheduleRefresh();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshUnread();
      }
    };

    window.addEventListener(
      "anyblog:discuss-unread",
      handleUnreadEvent
    );

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      clearInterval(poll);

      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }

      window.removeEventListener(
        "anyblog:discuss-unread",
        handleUnreadEvent
      );

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [
    token,
    account,
    refreshUnread,
    scheduleRefresh,
  ]);

  // ============================================================
  // DISCUSS — SOCKET EVENTS
  // ============================================================

  useEffect(() => {
    if (!token || !account) {
      return undefined;
    }

    return subscribeDiscussEvents((payload) => {
      const { type, data } = payload ?? {};

      if (type === "message:new" && data) {
        if (data.senderId !== account.id) {
          scheduleRefresh();
        }
      } else if (
        type === "conversation:read" &&
        data?.readerId === account.id
      ) {
        scheduleRefresh();
      } else if (
        type === "conversation:removed" ||
        type === "conversation:new" ||
        type === "socket:reconnected"
      ) {
        scheduleRefresh();
      }
    });
  }, [
    token,
    account,
    subscribeDiscussEvents,
    scheduleRefresh,
  ]);

  // ============================================================
  // NAVIGATION ACTIONS
  // ============================================================

  const handleNavigation = (item, active) => {
    const { to, path, sortBy } = item;

    const isDiscussItem = path === "/discuss";

    if (isDiscussItem) {
      navigate("/discuss", {
        replace: active,
      });

      return;
    }

    const destination =
      path ||
      to ||
      `/?sort=${encodeURIComponent(sortBy)}`;

    navigate(destination);
  };

  // Reels has its own navigation experience.
  if (isReelsPage) {
    return null;
  }

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <nav
      className={`bottom-navigation${navHidden ? " is-hidden" : ""}`}
      aria-label="Main navigation"
      onFocusCapture={revealNav}
      style={{
        "--bottom-navigation-item-count": itemCount,
      }}
    >
      {/* ======================================================
          MAIN NAVIGATION ITEMS
      ====================================================== */}

      {NAV_ITEMS.map((item) => {
        const {
          to,
          path,
          sortBy,
          label,
          Icon,
        } = item;

        const isPageDestination = Boolean(to || path);

        const isDiscussItem = path === "/discuss";

        const active = path
          ? location.pathname === path ||
            location.pathname.startsWith(`${path}/`)
          : to
            ? isFeed
            : isFeed && sort === sortBy;

        const showDiscussBadge =
          isDiscussItem &&
          Boolean(account) &&
          discussUnread > 0;

        const className = [
          "bottom-navigation-item",
          active ? "active" : "",
        ]
          .filter(Boolean)
          .join(" ");

        const accessibleLabel = showDiscussBadge
          ? `${label}, ${discussUnread} unread message${
              discussUnread === 1 ? "" : "s"
            }`
          : label;

        return (
          <button
            key={label}
            type="button"
            className={className}
            onClick={() => handleNavigation(item, active)}
            onPointerEnter={
              isDiscussItem ? preloadDiscuss : undefined
            }
            onFocus={
              isDiscussItem ? preloadDiscuss : undefined
            }
            aria-current={
              isPageDestination && active
                ? "page"
                : undefined
            }
            aria-pressed={
              !isPageDestination ? active : undefined
            }
            aria-label={accessibleLabel}
          >
            <Icon aria-hidden="true" />

            <span className="bottom-navigation-label">
              {label}
            </span>

            {showDiscussBadge && (
              <span
                className="bottom-navigation-badge"
                aria-hidden="true"
              >
                {discussUnread > 99
                  ? "99+"
                  : discussUnread}
              </span>
            )}
          </button>
        );
      })}

      {/* ======================================================
          NOTIFICATIONS
          Wrapper guarantees exactly one grid column.
      ====================================================== */}

      {account && (
        <div className="bottom-navigation-notification">
          <Suspense fallback={null}>
            <NotificationBell
              active={notificationsActive}
            />
          </Suspense>
        </div>
      )}
    </nav>
  );
}
