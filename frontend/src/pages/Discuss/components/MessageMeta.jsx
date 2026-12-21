import { Check, CheckCheck } from "lucide-react";
import { formatTime } from "../utils.js";

export default function MessageMeta({ message, mine, onRetry }) {
  const receipt = message.readAt
    ? "seen"
    : message.deliveredAt
      ? "delivered"
      : "sent";

  return (
    <span className="discuss-bubble-meta">
      {message.pending
        ? "Sending…"
        : message.failed
          ? "Not sent"
          : formatTime(message.createdAt)}
      {message.failed && (
        <button
          type="button"
          className="discuss-retry-btn"
          onClick={onRetry}
          title="Try sending again"
        >
          Retry
        </button>
      )}
      {message.editedAt && !message.deletedAt && (
        <span className="discuss-edited-mark"> · edited</span>
      )}
      {mine && !message.pending && !message.failed && (
        <span
          className={`discuss-receipt ${receipt}`}
          title={
            receipt === "seen"
              ? "Seen"
              : receipt === "delivered"
                ? "Delivered"
                : "Sent"
          }
        >
          {" · "}
          {receipt === "sent" ? (
            <Check size={12} aria-hidden="true" />
          ) : (
            <CheckCheck size={13} aria-hidden="true" />
          )}
          {receipt === "sent"
            ? "Sent"
            : receipt === "delivered"
              ? "Delivered"
              : "Seen"}
        </span>
      )}
    </span>
  );
}
