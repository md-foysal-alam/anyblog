import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, ShieldCheck, Video, X } from "lucide-react";
import ModalShell from "./ModalShell.jsx";

function formatStartedAt(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function MeetingModal({ meeting, chatName, onClose }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  if (!meeting) return null;

  const openMeeting = () => {
    window.open(meeting.url, "_blank", "noopener,noreferrer");
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(meeting.url);
      setCopied(true);
    } catch {
      window.prompt("Copy meeting link", meeting.url);
    }
  };

  return (
    <ModalShell
      label="Video meeting"
      className="discuss-meeting-modal"
      onClose={onClose}
    >
      <header className="discuss-modal-head">
        <div className="discuss-meeting-modal-title">
          <span className="discuss-meeting-modal-icon" aria-hidden="true">
            <Video size={20} />
          </span>
          <div>
            <h2>Meeting is ready</h2>
            <p className="muted">
              {chatName ? `Invite sent in ${chatName}` : "Invite sent in chat"}
              {formatStartedAt(meeting.startedAt)
                ? ` · ${formatStartedAt(meeting.startedAt)}`
                : ""}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="discuss-modal-close"
          onClick={onClose}
          aria-label="Close meeting dialog"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="discuss-meeting-body">
        <div className="discuss-meeting-preview">
          <span className="discuss-meeting-preview-badge">
            <span className="discuss-meeting-live-pulse" aria-hidden="true" />
            Live room
          </span>
          <strong>{chatName ? `${chatName} meeting` : "Video meeting"}</strong>
          <p className="muted">
            A join link was posted in the chat and everyone in this conversation
            can join from the banner or message.
          </p>
        </div>

        <div className="discuss-meeting-link-row">
          <code className="discuss-meeting-link" title={meeting.url}>
            {meeting.url}
          </code>
          <button
            type="button"
            className="discuss-meeting-copy"
            onClick={copyLink}
            aria-label="Copy meeting link"
            title="Copy meeting link"
          >
            {copied ? (
              <Check size={16} aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>

        <p className="discuss-meeting-note">
          <ShieldCheck size={14} aria-hidden="true" />
          Only people in this conversation received the invite.
        </p>
      </div>

      <div className="discuss-modal-footer discuss-meeting-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          Close
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm discuss-meeting-join"
          onClick={openMeeting}
        >
          <ExternalLink size={15} aria-hidden="true" />
          Join meeting
        </button>
      </div>
    </ModalShell>
  );
}
