import { X } from "lucide-react";
import VoiceMessagePlayer from "./VoiceMessagePlayer.jsx";

export default function AttachmentPreview({
  attachment,
  onRemove,
  onRetry,
}) {
  if (!attachment) return null;

  const isAudio = attachment.mediaType === "audio";
  const isVideo = attachment.mediaType === "video";
  const name =
    attachment.file?.name ||
    (isVideo ? "Video" : isAudio ? "Voice message" : "Photo");
  const progress = Math.round((attachment.progress || 0) * 100);

  const status = (
    <>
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
    </>
  );

  return (
    <div
      className={`discuss-composer-attachment ${attachment.status}${
        isAudio ? " is-audio" : ""
      }`}
    >
      {isAudio ? (
        <div className="discuss-attachment-voice">
          <VoiceMessagePlayer
            key={attachment.previewUrl}
            src={attachment.previewUrl}
          />
          <div className="discuss-attachment-voice-status">{status}</div>
          {attachment.status === "uploading" && (
            <span
              className="discuss-attachment-linear-progress"
              aria-hidden="true"
            >
              <span style={{ width: `${progress}%` }} />
            </span>
          )}
        </div>
      ) : (
        <>
          <div className="discuss-attachment-thumb">
            {isVideo ? (
              <video
                src={attachment.previewUrl}
                muted
                playsInline
                preload="metadata"
              />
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
            {status}
          </div>
        </>
      )}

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
