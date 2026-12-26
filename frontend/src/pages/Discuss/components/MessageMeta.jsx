import { Check, CheckCheck } from "lucide-react";
import { formatTime } from "../utils.js";

export default function MessageMeta({ message, mine, isGroup, onRetry, actions }) {
  const directReceipt = message.readAt
    ? "seen"
    : message.deliveredAt
      ? "delivered"
      : "sent";
  const seenByCount = Number(message.seenByCount) || 0;
  const memberCount = Number(message.memberCount) || 0;
  const groupSeen = isGroup && seenByCount > 0;
  const groupAllSeen = isGroup && Boolean(message.readByAll);
  const receipt = isGroup
    ? groupAllSeen
      ? "seen"
      : groupSeen
        ? "partial"
        : "sent"
    : directReceipt;
  const receiptTitle =
    receipt === "seen"
      ? "Seen"
      : receipt === "delivered"
        ? "Delivered"
        : receipt === "partial"
          ? `Seen by ${seenByCount}${memberCount ? ` of ${memberCount}` : ""}`
          : "Sent";
  const receiptLabel =
    receipt === "seen"
      ? "Seen"
      : receipt === "delivered"
        ? "Delivered"
        : receipt === "partial"
          ? `Seen by ${seenByCount}`
          : "Sent";

  const timeLabel = message.pending
    ? "Sending…"
    : message.failed
      ? "Not sent"
      : formatTime(message.createdAt);

  return (
    <span className="discuss-bubble-meta">
      <span className="discuss-bubble-time">{timeLabel}</span>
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
        <span className="discuss-edited-mark">edited</span>
      )}
      {mine && !message.pending && !message.failed && (
        <span
          className={`discuss-receipt ${receipt}`}
          title={receiptTitle}
          aria-label={receiptLabel}
        >
          {receipt === "sent" ? (
            <Check size={12} aria-hidden="true" />
          ) : (
            <CheckCheck size={13} aria-hidden="true" />
          )}
          <span className="discuss-receipt-label" aria-hidden="true">
            {receiptLabel}
          </span>
        </span>
      )}
      {actions}
    </span>
  );
}
