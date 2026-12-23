import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  Heart,
  MessageCircle,
  Pin,
  PinOff,
  Trash2,
  Users,
  X,
} from "lucide-react";
import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import MediaGallery from "../../../Components/MediaGallery.jsx";
import { getAvatarUrl } from "../../../utils/avatar.js";
import { formatRelativeTime } from "../utils.js";
import GroupComments from "./GroupComments.jsx";

export default function GroupPostCard({
  slug,
  post,
  account,
  token,
  canInteract,
  onToggleLike,
  onDelete,
  onApprove,
  onReject,
  onPin,
  onCommentDelta,
}) {
  const [showComments, setShowComments] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [moderating, setModerating] = useState(false);
  const isPending = post.status === "pending";
  const media = [];
  if (post.videoUrl) media.push({ type: "video", url: post.videoUrl });
  if (post.imageUrl) media.push({ type: "image", url: post.imageUrl });

  const runModeration = async (action) => {
    if (moderating || !action) return;
    setModerating(true);
    try {
      await action(post);
    } finally {
      setModerating(false);
    }
  };
  const author = post.author;
  const groupSlug = slug || post.group?.slug || "";
  const authorName = author?.displayName || author?.username || "Member";
  const authorLink = author?.username
    ? `/user/${encodeURIComponent(author.username)}`
    : "#";

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete(post);
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="group-post-card">
      <header className="group-post-head">
        <Link to={authorLink} className="group-post-avatar-link">
          <img
            src={getAvatarUrl(author, 128)}
            alt=""
            className="group-avatar"
            loading="lazy"
            decoding="async"
          />
        </Link>
        <div className="group-post-author-meta">
          <Link to={authorLink} className="group-post-author">
            {authorName}
          </Link>
          <span className="group-post-submeta">
            <span className="group-time">{formatRelativeTime(post.createdAt)}</span>
            {post.group?.name && groupSlug && (
              <Link
                to={`/groups/${encodeURIComponent(groupSlug)}`}
                className="group-post-in-group"
              >
                <Users size={12} aria-hidden="true" />
                in {post.group.name}
              </Link>
            )}
          </span>
        </div>
        <div className="group-post-badges">
          {isPending && (
            <span className="group-pending-pill">
              Pending approval
            </span>
          )}
          {post.isPinned && (
            <span className="group-pinned-pill">
              <Pin size={12} aria-hidden="true" />
              Pinned
            </span>
          )}
        </div>
        {post.canPin && !isPending && onPin && (
          <button
            type="button"
            className="group-icon-btn group-icon-btn-sm"
            onClick={() => runModeration(onPin)}
            disabled={moderating}
            aria-label={post.isPinned ? "Unpin post" : "Pin post"}
            title={post.isPinned ? "Unpin post" : "Pin post"}
          >
            {post.isPinned ? (
              <PinOff size={16} aria-hidden="true" />
            ) : (
              <Pin size={16} aria-hidden="true" />
            )}
          </button>
        )}
        {post.canDelete && (
          <div className="group-post-delete">
            {confirmDelete ? (
              <>
                <span className="group-muted-note">Delete post?</span>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  {deleting ? "Deleting…" : "Delete"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className="group-icon-btn group-icon-btn-sm"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete post"
                title="Delete post"
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </header>

      {post.content && (
        <MarkdownContent
          content={post.content}
          className="group-post-content"
        />
      )}

      {media.length > 0 && (
        <div className="group-post-media">
          <MediaGallery
            media={media}
            title={post.group?.name || `${authorName}'s group post`}
            label="Group post media"
          />
        </div>
      )}

      {post.canApprove && onApprove && (
        <div className="group-post-moderation">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => runModeration(onApprove)}
            disabled={moderating}
          >
            <Check size={14} aria-hidden="true" />
            Approve post
          </button>
          <button
            type="button"
            className="btn btn-danger-ghost btn-sm"
            onClick={() => runModeration(onReject)}
            disabled={moderating}
          >
            <X size={14} aria-hidden="true" />
            Reject
          </button>
        </div>
      )}

      <footer className="group-post-actions">
        <button
          type="button"
          className={`group-post-action ${post.likedByMe ? "is-liked" : ""}`}
          onClick={() => onToggleLike(post)}
          disabled={!account || !canInteract}
          aria-pressed={post.likedByMe}
          title={
            !account
              ? "Sign in to like posts"
              : !canInteract
                ? "Join the group to like posts"
                : undefined
          }
        >
          <Heart size={17} aria-hidden="true" fill={post.likedByMe ? "currentColor" : "none"} />
          {post.likedByMe ? "Liked" : "Like"}
          {post.reactionCount > 0 && (
            <span className="group-action-count">{post.reactionCount}</span>
          )}
        </button>
        <button
          type="button"
          className="group-post-action"
          onClick={() => setShowComments((value) => !value)}
          aria-expanded={showComments}
        >
          <MessageCircle size={17} aria-hidden="true" />
          {post.commentCount > 0
            ? `${post.commentCount} ${post.commentCount === 1 ? "comment" : "comments"}`
            : "Comment"}
        </button>
      </footer>

      {showComments && groupSlug && (
        <GroupComments
          slug={groupSlug}
          postId={post.id}
          token={token}
          account={account}
          canInteract={canInteract}
          onCommentDelta={onCommentDelta}
        />
      )}
    </article>
  );
}
