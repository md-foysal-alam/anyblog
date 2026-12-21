import { X } from "lucide-react";
import { snippetOf } from "../utils.js";

export default function ReplyPreview({
  replyTarget,
  accountId,
  resolveName,
  onCancel,
}) {
  if (!replyTarget) return null;
  const name =
    replyTarget.senderId === accountId
      ? "yourself"
      : resolveName(replyTarget.senderId, replyTarget.sender);

  return (
    <div className="discuss-composer-reply">
      <div className="discuss-composer-reply-text">
        <strong>Replying to {name}</strong>
        <span>{snippetOf(replyTarget)}</span>
      </div>
      <button
        type="button"
        className="discuss-composer-icon-btn"
        onClick={onCancel}
        aria-label="Cancel reply"
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
