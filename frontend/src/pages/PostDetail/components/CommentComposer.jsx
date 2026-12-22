import { Link } from "react-router-dom";
import MarkdownCommentEditor from "./MarkdownCommentEditor.jsx";
import { getAvatarUrl as avatarUrl } from "../../../utils/avatar.js";

export default function CommentComposer({
  account, accountProfileUrl, newComment, onChange, onSubmit, onKeyDown,
  submitting, commentsLoading, revision,
}) {
  return (
    <form onSubmit={onSubmit} className="comment-composer">
      {accountProfileUrl ? (
        <Link to={accountProfileUrl} className="composer-avatar-link"
          aria-label="Visit your profile">
          <img src={avatarUrl(account)} alt="" className="composer-avatar" loading="lazy" decoding="async" />
        </Link>
      ) : (
        <img src={avatarUrl(account)} alt="" className="composer-avatar" loading="lazy" decoding="async" />
      )}

      <div className="composer-main">
        <MarkdownCommentEditor
          key={revision} value={newComment} onChange={onChange}
          onKeyDown={onKeyDown}
          placeholder="Add to the discussion — Markdown supported"
          rows={3} ariaLabel="Write a comment"
        />
        <div className="composer-foot">
          <button type="submit" className="btn btn-primary"
            disabled={commentsLoading || submitting || !newComment.trim()}>
            {submitting ? "Posting…" : "Comment"}
          </button>
          <span className="composer-hint">Markdown supported · Ctrl + Enter to send</span>
        </div>
      </div>
    </form>
  );
}