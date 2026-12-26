import { Video, X } from "lucide-react";

export default function MeetingBanner({ meeting, onJoin, onDismiss }) {
  if (!meeting?.url) return null;

  return (
    <div className="discuss-meeting-banner" role="status">
      <span className="discuss-meeting-banner-icon" aria-hidden="true">
        <Video size={16} />
      </span>
      <span className="discuss-meeting-banner-text">
        <strong>Video meeting in progress</strong>
        <span className="muted">Join the call started in this chat.</span>
      </span>
      <button type="button" className="discuss-meeting-join" onClick={onJoin}>
        Join
      </button>
      <button
        type="button"
        className="discuss-meeting-dismiss"
        onClick={onDismiss}
        aria-label="Dismiss meeting invite"
        title="Dismiss"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
