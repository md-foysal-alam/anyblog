import { useState } from "react";
import { Link } from "react-router-dom";
import { Heart, MessageCircle, Pencil, Send, Trash2 } from "lucide-react";
import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import MarkdownCommentEditor from "../../PostDetail/components/MarkdownCommentEditor.jsx";
import { getAvatarUrl } from "../../../utils/avatar.js";
import { formatRelativeTime } from "../utils.js";

const isEdited = (comment) => {
  if (!comment?.updatedAt || !comment?.createdAt) return false;
  return (
    new Date(comment.updatedAt).getTime() -
      new Date(comment.createdAt).getTime() >
    1000
  );
};

export default function GroupCommentItem({
  comment,
  account,
  canInteract,
  depth = 0,
  onReply,
  onEdit,
  onDelete,
  onReact,
}) {
  const [replying, setReplying] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(comment.content || "");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [error, setError] = useState("");

  const author = comment.author;
  const authorName = author?.displayName || author?.username || "Member";
  const authorLink = author?.username
    ? `/user/${encodeURIComponent(author.username)}`
    : null;
  const replies = Array.isArray(comment.replies) ? comment.replies : [];
  const isCommentAuthor = Boolean(account?.id && account.id === author?.id);
  const canEdit = comment.canEdit ?? isCommentAuthor;
  const canDelete = comment.canDelete ?? isCommentAuthor;

  const submitReply = async (event) => {
    event?.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || submittingReply) return;
    setSubmittingReply(true);
    setError("");
    try {
      await onReply(comment.id, trimmed);
      setReplyText("");
      setReplying(false);
    } catch (err) {
      setError(err?.message || "Couldn't post your reply.");
    } finally {
      setSubmittingReply(false);
    }
  };

  const startEdit = () => {
    if (editing) return;
    setReplying(false);
    setEditText(comment.content || "");
    setEditing(true);
    setError("");
  };

  const submitEdit = async (event) => {
    event?.preventDefault();
    const trimmed = editText.trim();
    if (!trimmed || savingEdit) return;
    if (trimmed === String(comment.content || "").trim()) {
      setEditing(false);
      return;
    }
    setSavingEdit(true);
    setError("");
    try {
      await onEdit(comment, trimmed);
      setEditing(false);
    } catch (err) {
      setError(err?.message || "Couldn't update your comment.");
    } finally {
      setSavingEdit(false);
    }
  };

  const remove = async () => {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      await onDelete(comment);
    } catch (err) {
      setError(err?.message || "Couldn't delete this comment.");
      setDeleting(false);
    }
  };

  const toggleReact = async () => {
    if (reacting || !account || !canInteract) return;
    setReacting(true);
    setError("");
    try {
      await onReact(comment);
    } catch (err) {
      setError(err?.message || "Couldn't update your reaction.");
    } finally {
      setReacting(false);
    }
  };

  return (
    <li className={`group-comment-thread depth-${Math.min(depth, 3)}`}>
      <div className="group-comment">
        {authorLink ? (
          <Link
            to={authorLink}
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
        ) : (
          <img
            src={getAvatarUrl(author, 96)}
            alt=""
            className="group-avatar group-avatar-sm"
          />
        )}

        <div className="group-comment-body">
          <div className="group-comment-head">
            {authorLink ? (
              <Link to={authorLink} className="group-comment-author">
                {authorName}
              </Link>
            ) : (
              <span className="group-comment-author">{authorName}</span>
            )}
            <span className="group-time">{formatRelativeTime(comment.createdAt)}</span>
            {isEdited(comment) && <span className="group-comment-edited">edited</span>}
          </div>

          {editing ? (
            <form className="group-comment-edit-form" onSubmit={submitEdit}>
              <MarkdownCommentEditor
                compact
                autoFocus
                rows={2}
                value={editText}
                onChange={(event) => setEditText(event.target.value)}
                disabled={savingEdit}
                placeholder="Edit your comment… Markdown supported"
                ariaLabel="Edit comment"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !savingEdit) {
                    event.preventDefault();
                    setEditing(false);
                  }
                  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                    submitEdit(event);
                  }
                }}
              />
              <div className="group-comment-edit-actions">
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={savingEdit || !editText.trim()}
                >
                  {savingEdit ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditing(false)}
                  disabled={savingEdit}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <MarkdownContent
              content={comment.content}
              className="group-comment-text comment-markdown"
            />
          )}

          <div className="group-comment-actions">
            <button
              type="button"
              className={`group-comment-action ${comment.likedByMe ? "is-liked" : ""}`}
              onClick={toggleReact}
              disabled={!account || !canInteract || reacting}
              aria-pressed={Boolean(comment.likedByMe)}
              title={
                !account
                  ? "Sign in to like comments"
                  : !canInteract
                    ? "Join the group to like comments"
                    : undefined
              }
            >
              <Heart
                size={14}
                aria-hidden="true"
                fill={comment.likedByMe ? "currentColor" : "none"}
              />
              {comment.likedByMe ? "Liked" : "Like"}
              {(comment.likeCount || 0) > 0 && (
                <span className="group-action-count">{comment.likeCount}</span>
              )}
            </button>
            {account && canInteract && (
              <button
                type="button"
                className="group-comment-action"
                onClick={() => {
                  setEditing(false);
                  setReplying((value) => !value);
                }}
              >
                <MessageCircle size={14} aria-hidden="true" />
                {replying ? "Cancel" : "Reply"}
              </button>
            )}
            {canEdit && !editing && (
              <button
                type="button"
                className="group-comment-action"
                onClick={startEdit}
                disabled={deleting}
              >
                <Pencil size={13} aria-hidden="true" />
                Edit
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                className="group-comment-action is-danger"
                onClick={remove}
                disabled={deleting}
              >
                <Trash2 size={13} aria-hidden="true" />
                {deleting ? "Deleting…" : "Delete"}
              </button>
            )}
          </div>

          {error && (
            <p className="group-inline-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>

      {replying && (
        <form className="group-comment-reply-form" onSubmit={submitReply}>
          <MarkdownCommentEditor
            compact
            autoFocus
            rows={2}
            value={replyText}
            onChange={(event) => setReplyText(event.target.value)}
            disabled={submittingReply}
            placeholder={`Reply to ${authorName}… Markdown supported`}
            ariaLabel="Write a reply"
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                submitReply(event);
              }
            }}
          />
          <div className="group-comment-reply-actions">
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={submittingReply || !replyText.trim()}
            >
              <Send size={13} aria-hidden="true" />
              {submittingReply ? "Posting…" : "Reply"}
            </button>
          </div>
        </form>
      )}

      {replies.length > 0 && (
        <ul className="group-comment-replies">
          {replies.map((reply) => (
            <GroupCommentItem
              key={reply.id}
              comment={reply}
              account={account}
              canInteract={canInteract}
              depth={depth + 1}
              onReply={onReply}
              onEdit={onEdit}
              onDelete={onDelete}
              onReact={onReact}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
