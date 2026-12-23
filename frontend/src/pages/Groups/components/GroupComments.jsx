import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Send, Trash2 } from "lucide-react";
import { groupsApi } from "../../../api/groups.js";
import { getAvatarUrl } from "../../../utils/avatar.js";
import { formatRelativeTime } from "../utils.js";

export default function GroupComments({
  slug,
  postId,
  token,
  account,
  canInteract,
  onCommentDelta,
}) {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    groupsApi
      .comments(slug, postId, token, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        const data = res?.data ?? res;
        setComments(Array.isArray(data?.comments) ? data.comments : []);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        setError(err?.message || "Couldn't load comments.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [slug, postId, token]);

  const submit = async (event) => {
    event.preventDefault();
    const trimmed = content.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await groupsApi.createComment(
        slug,
        postId,
        { content: trimmed },
        token
      );
      const comment = res?.data?.comment ?? res?.comment;
      if (comment) {
        setComments((current) => [...current, comment]);
        onCommentDelta?.(1);
      }
      setContent("");
    } catch (err) {
      setError(err?.message || "Couldn't post your comment.");
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (commentId) => {
    if (deletingId) return;
    setDeletingId(commentId);
    setError("");
    try {
      await groupsApi.deleteComment(slug, postId, commentId, token);
      setComments((current) => current.filter((item) => item.id !== commentId));
      onCommentDelta?.(-1);
    } catch (err) {
      setError(err?.message || "Couldn't delete this comment.");
    } finally {
      setDeletingId("");
    }
  };

  return (
    <div className="group-comments">
      {loading ? (
        <p className="group-muted-note">Loading comments…</p>
      ) : comments.length === 0 ? (
        <p className="group-muted-note">No comments yet. Start the conversation.</p>
      ) : (
        <ul className="group-comment-list">
          {comments.map((comment) => {
            const author = comment.author;
            const authorName =
              author?.displayName || author?.username || "Member";
            return (
              <li key={comment.id} className="group-comment">
                <Link
                  to={author?.username ? `/user/${encodeURIComponent(author.username)}` : "#"}
                  className="group-comment-avatar-link"
                  aria-label={`Visit ${authorName}'s profile`}
                >
                  <img
                    src={getAvatarUrl(author, 96)}
                    alt=""
                    className="group-avatar group-avatar-sm"
                    loading="lazy"
                    decoding="async"
                  />
                </Link>
                <div className="group-comment-body">
                  <div className="group-comment-head">
                    <Link
                      to={author?.username ? `/user/${encodeURIComponent(author.username)}` : "#"}
                      className="group-comment-author"
                    >
                      {authorName}
                    </Link>
                    <span className="group-time">{formatRelativeTime(comment.createdAt)}</span>
                  </div>
                  <p className="group-comment-text">{comment.content}</p>
                </div>
                {comment.canDelete && (
                  <button
                    type="button"
                    className="group-icon-btn group-icon-btn-sm"
                    onClick={() => remove(comment.id)}
                    disabled={deletingId === comment.id}
                    aria-label="Delete comment"
                    title="Delete comment"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <p className="group-inline-error" role="alert">
          {error}
        </p>
      )}

      {!account ? (
        <p className="group-muted-note">
          <Link to="/signin">Sign in</Link> to join the conversation.
        </p>
      ) : !canInteract ? (
        <p className="group-muted-note">Join this group to comment on posts.</p>
      ) : (
        <form className="group-comment-form" onSubmit={submit}>
          <img
            src={getAvatarUrl(account, 96)}
            alt=""
            className="group-avatar group-avatar-sm"
            loading="lazy"
            decoding="async"
          />
          <input
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Write a comment…"
            maxLength={2000}
            aria-label="Write a comment"
            disabled={submitting}
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={submitting || !content.trim()}
          >
            <Send size={14} aria-hidden="true" />
            {submitting ? "Posting…" : "Send"}
          </button>
        </form>
      )}
    </div>
  );
}
