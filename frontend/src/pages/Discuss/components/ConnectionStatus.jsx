import { Wifi, WifiOff } from "lucide-react";

const STATUS_META = {
  online: {
    label: "Live",
    title: "Real-time connection active",
  },
  connecting: {
    label: "Connecting",
    title: "Connecting to real-time chat…",
  },
  offline: {
    label: "Offline",
    title: "Reconnecting to real-time chat…",
  },
};

export default function ConnectionStatus({ status = "connecting" }) {
  const meta = STATUS_META[status] ?? STATUS_META.offline;
  return (
    <span
      className={`discuss-status discuss-status-${status}`}
      title={meta.title}
      role="status"
    >
      {status === "online" ? (
        <Wifi size={13} aria-hidden="true" />
      ) : (
        <WifiOff size={13} aria-hidden="true" />
      )}
      {meta.label}
    </span>
  );
}
