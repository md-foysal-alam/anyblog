import { useEffect, useRef } from "react";
import { useDiscussSocketContext } from "../../../context/DiscussSocketContext.jsx";

/**
 * Discuss page adapter over the app-wide Discuss socket. It keeps the
 * `onEventRef` / `onReconnectRef` contract used by useDiscussRealtime while
 * the actual connection stays alive across route changes.
 */
export default function useDiscussSocket() {
  const { wsStatus, onlineIds, sendSocket, subscribe } =
    useDiscussSocketContext();
  const onEventRef = useRef(null);
  const onReconnectRef = useRef(null);

  useEffect(
    () =>
      subscribe((payload) => {
        if (payload?.type === "socket:reconnected") {
          onReconnectRef.current?.();
          return;
        }
        onEventRef.current?.(payload);
      }),
    [subscribe]
  );

  return { wsStatus, onlineIds, sendSocket, onEventRef, onReconnectRef };
}
