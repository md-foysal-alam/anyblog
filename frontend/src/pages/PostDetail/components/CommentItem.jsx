import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight, Flag, Pencil, Trash2 } from "lucide-react";
import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import MarkdownCommentEditor from "./MarkdownCommentEditor.jsx";
import CommentReactButton from "./CommentReactButton.jsx";
import { buildProfilePath } from "../../../api/postUrl.js";
import { timeAgo } from "../utils/date.js";
import { getReplyCount, isCommentEdited } from "../utils/commentTree.js";
import { errorMessage } from "../utils/errors.js";
import { getAvatarUrl as avatarUrl } from "../../../utils/avatar.js";

export default function CommentItem({
  postId, comment, postAuthorUsername, replyingTo, setReplyingTo, submitReply,
  account, token, onNeedAuth, onCommentReactionChange, deletingCommentId,
  onDeleteComment, onEditComment, onLoadReplies, isSubmitting,
  onReact, onReportComment, isNew = false, registerRef, depth = 0,
}) {
  const [replyText, setReplyText] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(comment.content || "");
  const [savingEdit, setSavingEdit] = useState(false);

  const isReplying = replyingTo === comment.id;
  const replyCount = getReplyCount(comment);
  const loadedReplies = comment.replies?.length || 0;
  const remainingReplies = Math.max(replyCount - loadedReplies, 0);

  const loadRepliesLabel =
    loadedReplies === 0
      ? `View ${remainingReplies || replyCount} ${(remainingReplies || replyCount) === 1 ? "reply" : "replies"}`
      : remainingReplies > 0
        ? `View ${remainingReplies} more ${remainingReplies === 1 ? "reply" : "replies"}`
        : "View more replies";

  const handleLoadReplies = async () => {
    if (loadingReplies || !onLoadReplies) return;
    setLoadingReplies(true);
    try { await onLoadReplies(comment); }
    catch (error) { window.alert(errorMessage(error)); }
    finally { setLoadingReplies(false); }
  };

  const isPostAuthor = postAuthorUsername && comment.author?.username === postAuthorUsername;
  const commentAuthorName = comment.author?.displayName || comment.author?.username || "…";
  const commentAuthorProfileUrl = buildProfilePath(comment.author?.username);
  const canManage = account?.id && account.id === comment.author?.id && !comment._optimistic;

  const startEdit = () => {
    if (!canManage || savingEdit) return;
    if (isReplying) setReplyingTo(null);
    setEditText(comment.content || "");
    setEditing(true);
    setCollapsed(false);
  };

  const cancelEdit = () => {
    if (savingEdit) return;
    setEditText(comment.content || "");
    setEditing(false);
  };

  const handleEditSubmit = async (event) => {
    event?.preventDefault();
    const text = editText.trim();
    if (savingEdit || !text || !canManage || !onEditComment) return;
    if (text === String(comment.content || "").trim()) { setEditing(false); return; }
    setSavingEdit(true);
    try { await onEditComment(comment, text); setEditing(false); }
    catch (error) { window.alert(errorMessage(error)); }
    finally { setSavingEdit(false); }
  };

  const editAction = canManage && (
    <button type="button" className="comment-edit-btn" onClick={startEdit}
      disabled={savingEdit || deletingCommentId === comment.id}
      aria-label={`Edit comment by ${commentAuthorName}`}>
      <Pencil size={14} />Edit
    </button>
  );

  const deleteAction = canManage && (
    <button type="button" className="comment-delete-btn" onClick={() => onDeleteComment(comment)}
      disabled={deletingCommentId === comment.id || savingEdit}
      aria-label={`Delete comment by ${commentAuthorName}`}>
      <Trash2 size={14} />{deletingCommentId === comment.id ? "Deleting…" : "Delete"}
    </button>
  );

  const reportAction = account && !canManage && comment.id && !comment._optimistic && onReportComment && (
    <button type="button" className="reply-btn comment-report-btn" onClick={() => onReportComment(comment)}
      aria-label={`Report comment by ${commentAuthorName}`}>
      <Flag size={13} />Report
    </button>
  );

  const handleReplySubmit = (event) => {
    event.preventDefault();
    const text = replyText.trim();
    if (!text) return;
    submitReply(text, comment.id, () => { setReplyText(""); setReplyingTo(null); });
  };

  return (
    <div
      className={`comment ${isNew ? "comment-new" : ""} ${comment._optimistic ? "comment-pending" : ""} ${collapsed ? "collapsed" : ""} ${depth >= 2 ? "deep" : ""}`}
      ref={isNew ? registerRef : undefined}
    >
      <div className="comment-rail">
        {commentAuthorProfileUrl ? (
          <Link to={commentAuthorProfileUrl} className="comment-avatar-link"
            aria-label={`Visit ${commentAuthorName}'s profile`}>
            <img src={avatarUrl(comment.author)} alt="" className="comment-avatar" loading="lazy" decoding="async" />
          </Link>
        ) : (
          <img src={avatarUrl(comment.author)} alt="" className="comment-avatar" loading="lazy" decoding="async" />
        )}
        {!collapsed && (
          <button type="button" className="thread-line" onClick={() => setCollapsed(true)}
            aria-label="Collapse thread" title="Collapse thread" />
        )}
      </div>

      <div className="comment-main">
        <div className="comment-box">
          <div className="comment-meta">
            {commentAuthorProfileUrl ? (
              <Link to={commentAuthorProfileUrl} className="comment-author comment-author-link">
                {commentAuthorName}
              </Link>
            ) : (
              <span className="comment-author">{commentAuthorName}</span>
            )}
            {isPostAuthor && <span className="post-author-tag">Author</span>}
            <span className="comment-date">{timeAgo(comment.createdAt)}</span>
            {isCommentEdited(comment) && (
              <span className="comment-edited"
                title={comment.updatedAt ? `Edited ${timeAgo(comment.updatedAt)}` : "Edited"}>
                edited
              </span>
            )}
            {comment._optimistic && <span className="comment-pending-tag">sending…</span>}
          </div>

          {collapsed ? (
            <div className="comment-actions">
              <button type="button" className="collapse-btn" onClick={() => setCollapsed(false)}>
                <ChevronRight />Expand
                {replyCount > 0 && (
                  <span className="collapsed-summary">
                    · {replyCount} {replyCount === 1 ? "reply" : "replies"}
                  </span>
                )}
              </button>
              {editAction}{deleteAction}{reportAction}
            </div>
          ) : editing ? (
            <form className="comment-edit-form" onSubmit={handleEditSubmit}>
              <MarkdownCommentEditor
                autoFocus rows={3} value={editText}
                onChange={(event) => setEditText(event.target.value)}
                disabled={savingEdit}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !savingEdit) { event.preventDefault(); cancelEdit(); }
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) handleEditSubmit(event);
                }}
                placeholder="Edit your comment… Markdown supported"
                ariaLabel="Edit comment"
              />
              <div className="comment-edit-actions">
                <button type="submit" className="btn btn-primary btn-sm"
                  disabled={savingEdit || !editText.trim() || editText.trim() === String(comment.content || "").trim()}>
                  {savingEdit ? "Saving…" : "Save changes"}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={cancelEdit} disabled={savingEdit}>
                  Cancel
                </button>
                <span className="comment-edit-hint">Markdown supported · Esc to cancel</span>
              </div>
            </form>
          ) : (
            <>
              <div className="comment-body">
                <MarkdownContent content={comment.content} className="comment-markdown" />
              </div>
              <div className="comment-actions">
                <CommentReactButton postId={postId} comment={comment} account={account}
                  token={token} onNeedAuth={onNeedAuth} onChange={onCommentReactionChange}
                  onReact={onReact} />
                <button type="button" onClick={() => setReplyingTo(isReplying ? null : comment.id)}
                  className="reply-btn" disabled={comment._optimistic}>
                  {isReplying ? "Cancel" : "Reply"}
                </button>
                {editAction}{deleteAction}{reportAction}
                <button type="button" className="collapse-btn" onClick={() => setCollapsed(true)}
                  aria-label="Collapse thread">
                  <ChevronDown />Collapse
                </button>
              </div>
            </>
          )}
        </div>

        {!collapsed && isReplying && (
          <form onSubmit={handleReplySubmit} className="reply-form">
            <MarkdownCommentEditor
              autoFocus compact rows={2} value={replyText}
              onChange={(event) => setReplyText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) handleReplySubmit(event);
              }}
              placeholder="Write a reply… Markdown supported"
              ariaLabel="Write a reply"
            />
            <button type="submit" className="btn btn-primary btn-sm"
              disabled={isSubmitting || !replyText.trim()}>
              Send
            </button>
          </form>
        )}

        {!collapsed && comment.replies?.length > 0 && (
          <div className="reply-list">
            {comment.replies.map((reply) => (
              <CommentItem key={reply.id} postId={postId} comment={reply}
                postAuthorUsername={postAuthorUsername} replyingTo={replyingTo}
                setReplyingTo={setReplyingTo} submitReply={submitReply}
                account={account} token={token} onNeedAuth={onNeedAuth}
                onCommentReactionChange={onCommentReactionChange}
                deletingCommentId={deletingCommentId}
                onDeleteComment={onDeleteComment} onEditComment={onEditComment}
                onLoadReplies={onLoadReplies} isSubmitting={isSubmitting}
                onReact={onReact} onReportComment={onReportComment}
                depth={depth + 1} isNew={false} />
            ))}
          </div>
        )}

        {!collapsed && comment.repliesHasMore && (
          <button type="button" className="load-replies-btn" onClick={handleLoadReplies}
            disabled={loadingReplies}>
            {loadingReplies ? "Loading replies…" : loadRepliesLabel}
          </button>
        )}
      </div>
    </div>
  );
}