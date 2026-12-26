import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext.jsx";
import { discussApi } from "../api/discuss.js";

/**
 * Single app-wide Discuss real-time connection.
 *
 * The socket lives at the application root so navigating between pages never
 * disconnects, reconnects, or drops presence. Every consumer (the Discuss
 * workspace, the unread badge, future widgets) subscribes to the same stream.
 */
const DiscussSocketContext = createContext(null);

const BASE_RETRY_MS = 800;
const MAX_RETRY_MS = 15000;

export function DiscussSocketProvider({ children }) {
  const { token, account } = useAuth();
  const [wsStatus, setWsStatus] = useState(token ? "connecting" : "offline");
  const [onlineIds, setOnlineIds] = useState(() => new Set());

  const wsRef = useRef(null);
  const handlersRef = useRef(new Set());
  const accountIdRef = useRef(account?.id ?? null);

  if (!token) {
    if (wsStatus !== "offline") setWsStatus("offline");
    if (onlineIds.size !== 0) setOnlineIds(new Set());
  }

  useEffect(() => {
    accountIdRef.current = account?.id ?? null;
  }, [account?.id]);

  const subscribe = useCallback((handler) => {
    if (typeof handler !== "function") return () => {};
    handlersRef.current.add(handler);
    return () => {
      handlersRef.current.delete(handler);
    };
  }, []);

  const emit = useCallback((payload) => {
    for (const handler of handlersRef.current) {
      try {
        handler(payload);
      } catch {
        /* one consumer failing must not stop the rest */
      }
    }
  }, []);

  const sendSocket = useCallback((payload) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;
    let attempts = 0;
    let retryTimer = null;
    let socket = null;
    let hasConnected = false;
    let pingTimer = null;
    let connecting = false;

    const clearRetry = () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      clearRetry();
      const delay =
        Math.min(BASE_RETRY_MS * 2 ** attempts, MAX_RETRY_MS) +
        Math.floor(Math.random() * 350);
      attempts += 1;
      retryTimer = setTimeout(() => {
        void connect();
      }, delay);
    };

    const connect = async () => {
      if (cancelled || connecting) return;
      if (
        socket &&
        (socket.readyState === WebSocket.OPEN ||
          socket.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      connecting = true;
      try {
        if (!hasConnected) setWsStatus("connecting");
        const issued = await discussApi.createWsTicket(token);
        if (cancelled) return;
        const ticket = issued?.ticket ?? issued?.data?.ticket;
        if (!ticket) {
          throw new Error("Could not create a realtime session ticket.");
        }
        if (
          socket &&
          (socket.readyState === WebSocket.OPEN ||
            socket.readyState === WebSocket.CONNECTING)
        ) {
          return;
        }

        socket = new WebSocket(discussApi.socketUrl(ticket));
        wsRef.current = socket;

        socket.onopen = () => {
          if (cancelled || wsRef.current !== socket) return;
          const isReconnect = hasConnected;
          hasConnected = true;
          attempts = 0;
          clearRetry();
          setWsStatus("online");
          try {
            // Mark every pending incoming message as delivered on (re)connect.
            socket.send(JSON.stringify({ type: "message:delivered" }));
          } catch {
            /* the next connect will retry delivery */
          }
          if (pingTimer) clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (wsRef.current?.readyState !== WebSocket.OPEN) return;
            try {
              wsRef.current.send(JSON.stringify({ type: "ping" }));
            } catch {
              /* close handler drives reconnect */
            }
          }, 25000);
          if (isReconnect) emit({ type: "socket:reconnected" });
        };

        socket.onmessage = (event) => {
          if (cancelled || wsRef.current !== socket) return;
          let payload;
          try {
            payload = JSON.parse(event.data);
          } catch {
            return;
          }
          if (!payload?.type) return;

          if (payload.type === "ready") {
            const list = payload?.data?.onlineAccountIds;
            setOnlineIds(new Set(Array.isArray(list) ? list : []));
          } else if (payload.type === "presence" && payload?.data?.accountId) {
            const { accountId: presenceId, online } = payload.data;
            setOnlineIds((current) => {
              if (online ? current.has(presenceId) : !current.has(presenceId)) {
                return current;
              }
              const next = new Set(current);
              if (online) next.add(presenceId);
              else next.delete(presenceId);
              return next;
            });
          } else if (payload.type === "message:new" && payload.data?.id) {
            const senderId = payload.data.senderId;
            // Group messages track read state through per-member cursors rather
            // than per-message delivered flags, so only acknowledge direct ones.
            const isGroupMessage = payload.data.memberCount != null;
            if (senderId && senderId !== accountIdRef.current && !isGroupMessage) {
              try {
                socket.send(
                  JSON.stringify({
                    type: "message:delivered",
                    conversationId: payload.data.conversationId,
                    messageId: payload.data.id,
                  })
                );
              } catch {
                /* reconnect handles pending delivery */
              }
            }
          }

          emit(payload);
        };

        socket.onclose = (event) => {
          if (wsRef.current === socket) wsRef.current = null;
          if (cancelled) return;
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          setWsStatus("offline");
          // 4001 = session ended/suspended by the server; reconnect only after
          // the auth token changes (which restarts this effect).
          if (event?.code === 4001) return;
          scheduleReconnect();
        };

        socket.onerror = () => {
          try {
            socket.close();
          } catch {
            /* close handler drives reconnect */
          }
        };
      } catch (error) {
        if (cancelled) return;
        setWsStatus("offline");
        // An invalid/revoked session can't be fixed by retrying the ticket
        // endpoint; wait for auth state to change instead of hammering it.
        const status = error?.status;
        if (status !== 401 && status !== 403) scheduleReconnect();
      } finally {
        connecting = false;
      }
    };

    const reconnectNow = () => {
      if (cancelled) return;
      if (
        socket &&
        (socket.readyState === WebSocket.OPEN ||
          socket.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      attempts = 0;
      clearRetry();
      void connect();
    };

    const handleOnline = () => reconnectNow();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") reconnectNow();
    };

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);

    void connect();

    return () => {
      cancelled = true;
      clearRetry();
      if (pingTimer) clearInterval(pingTimer);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onclose = null;
        socket.onerror = null;
        try {
          socket.close();
        } catch {
          /* already closed */
        }
      }
      if (wsRef.current === socket) wsRef.current = null;
    };
  }, [token, emit]);

  const value = useMemo(
    () => ({ wsStatus, onlineIds, sendSocket, subscribe }),
    [wsStatus, onlineIds, sendSocket, subscribe]
  );

  return (
    <DiscussSocketContext.Provider value={value}>
      {children}
    </DiscussSocketContext.Provider>
  );
}

export function useDiscussSocketContext() {
  const ctx = useContext(DiscussSocketContext);
  if (!ctx) {
    throw new Error(
      "useDiscussSocketContext must be used inside <DiscussSocketProvider>"
    );
  }
  return ctx;
}
