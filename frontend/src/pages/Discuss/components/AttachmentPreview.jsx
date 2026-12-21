import { Mic, X } from "lucide-react";

export default function AttachmentPreview({
  attachment,
  onRemove,
  onRetry,
}) {
  if (!attachment) return null;

  const name =
    attachment.file?.name ||
    (attachment.mediaType === "video"
      ? "Video"
      : attachment.mediaType === "audio"
        ? "Voice message"
        : "Photo");
  const progress = Math.round((attachment.progress || 0) * 100);

  return (
    <div className={`discuss-composer-attachment ${attachment.status}`}>
      <div className="discuss-attachment-thumb">
        {attachment.mediaType === "video" ? (
          <video src={attachment.previewUrl} muted playsInline preload="metadata" />
        ) : attachment.mediaType === "audio" ? (
          <span className="discuss-attachment-audio">
            <Mic size={18} aria-hidden="true" />
            <audio
              src={attachment.previewUrl}
              controls
              preload="metadata"
            />
          </span>
        ) : (
          <img src={attachment.previewUrl} alt="Attachment preview" />
        )}
        {attachment.status === "uploading" && (
          <span className="discuss-attachment-progress" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </span>
        )}
      </div>

      <div className="discuss-attachment-info">
        <strong title={name}>{name}</strong>
        {attachment.status === "uploading" && (
          <span>Uploading… {progress}%</span>
        )}
        {attachment.status === "ready" && <span>Ready to send</span>}
        {attachment.status === "error" && (
          <span className="discuss-attachment-error">
            {attachment.error || "Couldn't upload this file."}
          </span>
        )}
        {attachment.status === "error" && (
          <button
            type="button"
            className="discuss-mini-btn"
            onClick={onRetry}
          >
            Retry
          </button>
        )}
      </div>

      <button
        type="button"
        className="discuss-composer-icon-btn"
        onClick={onRemove}
        aria-label="Remove attachment"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
