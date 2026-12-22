import { useCallback, useEffect, useRef, useState } from "react";
import { discussApi } from "../../../api/discuss.js";

/**
 * Owns the real-time WebSocket connection for Discuss: initial connect,
 * exponential-backoff reconnects and a stable `sendSocket` helper.
 *
 * The socket lifecycle does not depend on the event handler, so re-renders
 * never tear down a healthy connection. Consumers assign `onEventRef` and
 * `onReconnectRef` through useDiscussRealtime.
 */
export default function useDiscussSocket({ token }) {
  const [wsStatus, setWsStatus] = useState("connecting");
  const [onlineIds, setOnlineIds] = useState(() => new Set());
  const wsRef = useRef(null);
  const hasConnectedRef = useRef(false);
  const onEventRef = useRef(null);
  const onReconnectRef = useRef(null);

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

    hasConnectedRef.current = false;
    setOnlineIds(new Set());
    let cancelled = false;
    let attempts = 0;
    let retryTimer = null;
    let socket = null;

    const connect = () => {
      if (cancelled) return;
      setWsStatus("connecting");
      socket = new WebSocket(discussApi.socketUrl(token));
      wsRef.current = socket;

      socket.onopen = () => {
        if (cancelled) return;
        const isReconnect = hasConnectedRef.current;
        attempts = 0;
        hasConnectedRef.current = true;
        setWsStatus("online");
        try {
          socket.send(JSON.stringify({ type: "message:delivered" }));
        } catch {
          /* pending messages will be marked delivered on the next connect */
        }
        if (isReconnect) onReconnectRef.current?.();
      };

      socket.onmessage = (event) => {
        if (cancelled) return;
        let payload;
        try {
          payload = JSON.parse(event.data);
        } catch {
          /* ignore malformed frames */
          return;
        }
        if (payload?.type === "ready") {
          const list = payload?.data?.onlineAccountIds;
          setOnlineIds(new Set(Array.isArray(list) ? list : []));
        } else if (payload?.type === "presence" && payload?.data?.accountId) {
          const { accountId, online } = payload.data;
          setOnlineIds((current) => {
            const next = new Set(current);
            if (online) next.add(accountId);
            else next.delete(accountId);
            return next;
          });
        }
        onEventRef.current?.(payload);
      };

      socket.onclose = () => {
        if (cancelled) return;
        if (wsRef.current === socket) wsRef.current = null;
        setWsStatus("offline");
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
      if (wsRef.current === socket) wsRef.current = null;
    };
  }, [token]);

  return { wsStatus, onlineIds, sendSocket, onEventRef, onReconnectRef };
}
