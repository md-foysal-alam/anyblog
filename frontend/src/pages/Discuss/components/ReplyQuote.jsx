import { snippetOf } from "../utils.js";

export default function ReplyQuote({ replyTo, resolveName, onJump }) {
  if (!replyTo) return null;
  return (
    <button
      type="button"
      className="discuss-reply-quote"
      onClick={() => onJump(replyTo.id)}
      title="Go to replied message"
    >
      <span className="discuss-reply-quote-name">
        {resolveName(replyTo.senderId, replyTo.sender)}
      </span>
      <span className="discuss-reply-quote-text">{snippetOf(replyTo)}</span>
    </button>
  );
}
