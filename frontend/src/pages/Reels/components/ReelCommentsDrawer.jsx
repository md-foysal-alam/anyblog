import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Heart,
  LoaderCircle,
  Pencil,
  Reply,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { reelsApi } from "../../../api/reels.js";
import { buildProfilePath } from "../../../api/postUrl.js";
import { getAvatarUrl } from "../../../utils/avatar.js";

const formatCount = (value) => {
  const count = Number(value) || 0;
  return count > 0 ? String(count) : "";
};

function timeAgo(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

const countTree = (nodes) =>
  nodes.reduce(
    (total, node) =>
      total + 1 + countTree(Array.isArray(node.replies) ? node.replies : []),
    0
  );

const updateTree = (nodes, id, updater) =>
  nodes.map((node) => {
    if (node.id === id) return updater(node);
    const replies = Array.isArray(node.replies) ? node.replies : [];
    return { ...node, replies: updateTree(replies, id, updater) };
  });

const removeFromTree = (nodes, id) =>
  nodes
    .filter((node) => node.id !== id)
    .map((node) => ({
      ...node,
      replies: removeFromTree(
        Array.isArray(node.replies) ? node.replies : [],
        id
      ),
    }));

const appendReply = (nodes, parentId, comment) =>
  nodes.map((node) => {
    if (node.id === parentId) {
      return {
        ...node,
        replyCount: (node.replyCount || 0) + 1,
        replies: [...(Array.isArray(node.replies) ? node.replies : []), comment],
      };
    }
    return {
      ...node,
      replies: appendReply(
        Array.isArray(node.replies) ? node.replies : [],
        parentId,
        comment
      ),
    };
  });

export default function ReelCommentsDrawer({
  reel,
  open,
  account,
  token,
  onClose,
  onNeedAuth,
  onCountChange,
  onToast,
}) {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const [busyId, setBusyId] = useState("");
  const inputRef = useRef(null);

  const reelId = reel?.id || "";

  useEffect(() => {
    if (!open || !reelId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    setComments([]);
    setText("");
    setReplyTo(null);
    setEditingId(null);

    reelsApi
      .comments(reelId, token)
      .then((res) => {
        if (cancelled) return;
        const list = res?.data?.comments ?? res?.comments ?? [];
        setComments(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || "Couldn't load comments.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, reelId, token]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !reel) return null;

  const focusInput = (replyTarget = null) => {
    setReplyTo(replyTarget);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const submitComment = async (event) => {
    event?.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    if (!account || !token) {
      onNeedAuth?.();
      return;
    }

    setSending(true);
    setError("");
    try {
      const res = await reelsApi.addComment(
        reelId,
        content,
        replyTo?.id || null,
        token
      );
      const comment = res?.data?.comment ?? res?.comment;
      if (!comment) throw new Error("Comment could not be created.");
      setComments((current) =>
        replyTo ? appendReply(current, replyTo.id, comment) : [...current, comment]
      );
      setText("");
      setReplyTo(null);
      onCountChange?.(1);
    } catch (err) {
      setError(err?.message || "Couldn't post your comment.");
    } finally {
      setSending(false);
    }
  };

  const reactToComment = async (comment) => {
    if (!account || !token) {
      onNeedAuth?.();
      return;
    }
    if (busyId === comment.id) return;
    setBusyId(comment.id);
    try {
      const res = await reelsApi.reactComment(reelId, comment.id, token);
      const data = res?.data ?? res;
      setComments((current) =>
        updateTree(current, comment.id, (node) => ({
          ...node,
          likedByMe: Boolean(data?.liked),
          reactionCount: Number(data?.reactionCount) || 0,
        }))
      );
    } catch (err) {
      onToast?.(err?.message || "Couldn't update the like.");
    } finally {
      setBusyId("");
    }
  };

  const startEdit = (comment) => {
    setEditingId(comment.id);
    setEditText(comment.content);
  };

  const saveEdit = async (comment) => {
    const content = editText.trim();
    if (!content || busyId === comment.id) return;
    setBusyId(comment.id);
    try {
      const res = await reelsApi.updateComment(
        reelId,
        comment.id,
        content,
        token
      );
      const updated = res?.data?.comment ?? res?.comment;
      setComments((current) =>
        updateTree(current, comment.id, (node) => ({
          ...node,
          content: updated?.content ?? content,
          updatedAt: updated?.updatedAt ?? node.updatedAt,
        }))
      );
      setEditingId(null);
      setEditText("");
    } catch (err) {
      setError(err?.message || "Couldn't update the comment.");
    } finally {
      setBusyId("");
    }
  };

  const deleteComment = async (comment) => {
    if (busyId === comment.id) return;
    if (!window.confirm("Delete this comment?")) return;
    setBusyId(comment.id);
    try {
      await reelsApi.deleteComment(reelId, comment.id, token);
      const removed = 1 + countTree(Array.isArray(comment.replies) ? comment.replies : []);
      setComments((current) => removeFromTree(current, comment.id));
      onCountChange?.(-removed);
    } catch (err) {
      setError(err?.message || "Couldn't delete the comment.");
    } finally {
      setBusyId("");
    }
  };

  const renderComment = (comment, depth = 0) => {
    const profileUrl = buildProfilePath(comment.author?.username);
    const isEditing = editingId === comment.id;
    const replies = Array.isArray(comment.replies) ? comment.replies : [];

    return (
      <div
        key={comment.id}
        className={`reel-comment${depth > 0 ? " is-reply" : ""}`}
      >
        <div className="reel-comment-row">
          {profileUrl ? (
            <Link to={profileUrl} className="reel-comment-avatar-link">
              <img
                src={getAvatarUrl(comment.author, 72)}
                alt=""
                className="reel-comment-avatar"
                loading="lazy"
              />
            </Link>
          ) : (
            <img
              src={getAvatarUrl(comment.author, 72)}
              alt=""
              className="reel-comment-avatar"
            />
          )}

          <div className="reel-comment-body">
            {profileUrl ? (
              <Link to={profileUrl} className="reel-comment-author">
                {comment.author?.displayName ||
                  comment.author?.username ||
                  "Unknown"}
              </Link>
            ) : (
              <span className="reel-comment-author">
                {comment.author?.displayName ||
                  comment.author?.username ||
                  "Unknown"}
              </span>
            )}

            {isEditing ? (
              <div className="reel-comment-edit">
                <textarea
                  value={editText}
                  onChange={(event) => setEditText(event.target.value)}
                  rows={2}
                  maxLength={2000}
                />
                <div className="reel-comment-edit-actions">
                  <button
                    type="button"
                    className="reel-small-btn primary"
                    onClick={() => saveEdit(comment)}
                    disabled={busyId === comment.id || !editText.trim()}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="reel-small-btn"
                    onClick={() => {
                      setEditingId(null);
                      setEditText("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="reel-comment-content">{comment.content}</p>
            )}

            <div className="reel-comment-actions">
              <span className="reel-comment-time">
                {timeAgo(comment.createdAt)}
              </span>
              <button
                type="button"
                className={`reel-comment-action${
                  comment.likedByMe ? " is-liked" : ""
                }`}
                onClick={() => reactToComment(comment)}
                aria-pressed={Boolean(comment.likedByMe)}
              >
                <Heart
                  size={14}
                  fill={comment.likedByMe ? "currentColor" : "none"}
                />
                {comment.likedByMe ? "Liked" : "Like"}
                {comment.reactionCount > 0
                  ? ` ${formatCount(comment.reactionCount)}`
                  : ""}
              </button>
              <button
                type="button"
                className="reel-comment-action"
                onClick={() => focusInput(comment)}
              >
                <Reply size={14} />
                Reply
              </button>
              {comment.canEdit && !isEditing && (
                <button
                  type="button"
                  className="reel-comment-action"
                  onClick={() => startEdit(comment)}
                >
                  <Pencil size={13} />
                  Edit
                </button>
              )}
              {comment.canDelete && (
                <button
                  type="button"
                  className="reel-comment-action danger"
                  onClick={() => deleteComment(comment)}
                  disabled={busyId === comment.id}
                >
                  <Trash2 size={13} />
                  Delete
                </button>
              )}
            </div>
          </div>
        </div>

        {replies.length > 0 && (
          <div className="reel-comment-replies">
            {replies.map((reply) => renderComment(reply, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="reel-comments-backdrop" onClick={onClose}>
      <aside
        className="reel-comments-drawer"
        role="dialog"
        aria-label="Reel comments"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="reel-comments-head">
          <div>
            <h2>Comments</h2>
            <span>{reel.commentCount || 0} comments</span>
          </div>
          <button
            type="button"
            className="reel-icon-btn dark"
            onClick={onClose}
            aria-label="Close comments"
          >
            <X size={20} />
          </button>
        </header>

        <div className="reel-comments-list">
          {loading && (
            <div className="reel-comments-state">
              <LoaderCircle className="spin" size={22} />
              Loading comments…
            </div>
          )}

          {!loading && error && (
            <p className="reel-comments-error" role="alert">
              {error}
            </p>
          )}

          {!loading && !comments.length && !error && (
            <div className="reel-comments-empty">
              <p>No comments yet.</p>
              <span>Be the first to share what you think.</span>
            </div>
          )}

          {!loading && comments.map((comment) => renderComment(comment))}
        </div>

        <form className="reel-comments-form" onSubmit={submitComment}>
          {replyTo && (
            <div className="reel-replying-to">
              <span>
                Replying to{" "}
                <strong>
                  {replyTo.author?.displayName ||
                    replyTo.author?.username ||
                    "comment"}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {account && token ? (
            <div className="reel-comment-input-row">
              <img
                src={getAvatarUrl(account, 72)}
                alt=""
                className="reel-comment-avatar"
              />
              <input
                ref={inputRef}
                type="text"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={
                  replyTo
                    ? `Reply to ${
                        replyTo.author?.displayName ||
                        replyTo.author?.username ||
                        "comment"
                      }…`
                    : "Write a comment…"
                }
                maxLength={2000}
                disabled={sending}
              />
              <button
                type="submit"
                className="reel-send-btn"
                disabled={sending || !text.trim()}
                aria-label="Post comment"
              >
                {sending ? (
                  <LoaderCircle className="spin" size={18} />
                ) : (
                  <Send size={18} />
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="reel-signin-comment"
              onClick={() => onNeedAuth?.()}
            >
              Sign in to comment
            </button>
          )}
        </form>
      </aside>
    </div>
  );
}
