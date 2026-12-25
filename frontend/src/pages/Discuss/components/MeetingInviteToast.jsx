import { ExternalLink, MessageSquare, Video, X } from "lucide-react";

export default function MeetingInviteToast({
  meeting,
  starterName,
  conversationName,
  isCurrentConversation = false,
  onJoin,
  onOpenConversation,
  onDismiss,
}) {
  if (!meeting) return null;
  return (
    <div className="discuss-meeting-invite" role="status" aria-live="polite">
      <span className="discuss-meeting-invite-icon" aria-hidden="true">
        <Video size={18} />
      </span>
      <div className="discuss-meeting-invite-copy">
        <strong>{starterName || "Someone"} started a meeting</strong>
        <span>
          {conversationName ? conversationName : "In your chat"} · Tap to join
        </span>
      </div>
      <div className="discuss-meeting-invite-actions">
        {!isCurrentConversation && onOpenConversation && (
          <button
            type="button"
            className="discuss-meeting-invite-open"
            onClick={onOpenConversation}
            title="Open conversation"
            aria-label="Open conversation"
          >
            <MessageSquare size={16} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary btn-sm discuss-meeting-invite-join"
          onClick={onJoin}
        >
          <ExternalLink size={14} aria-hidden="true" />
          Join
        </button>
        <button
          type="button"
          className="discuss-meeting-invite-dismiss"
          onClick={onDismiss}
          aria-label="Dismiss meeting invite"
          title="Dismiss"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
