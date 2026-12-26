import { ArrowDown } from "lucide-react";

export default function NewMessagesPill({ count = 0, onClick }) {
  const hasNew = count > 0;
  const label = hasNew
    ? count === 1
      ? "1 new message"
      : `${count} new messages`
    : "Scroll to latest messages";

  return (
    <button
      type="button"
      className={`discuss-scroll-pill${hasNew ? " has-new" : ""}`}
      onClick={onClick}
      aria-label={hasNew ? `Jump to bottom: ${label}` : label}
      title={label}
    >
      <ArrowDown size={16} aria-hidden="true" />
      {hasNew && (
        <span>{count === 1 ? "New message" : `${count} new messages`}</span>
      )}
    </button>
  );
}
