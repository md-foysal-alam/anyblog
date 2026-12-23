import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, Ellipsis, Pin, PinOff, Trash2, X } from "lucide-react";
import PostCard from "../../Feed/components/PostCard.jsx";
import { getAbsolutePostUrl } from "../../Feed/utils.js";
import GroupModalShell from "./GroupModalShell.jsx";
import GroupPostComposer from "./GroupPostComposer.jsx";

const noop = () => {};

/**
 * Renders a group post using the same card design as the home feed.
 * Group-specific affordances (group badge, pending/pinned status, moderation
 * actions) are layered on through PostCard's badges/extraActions slots.
 */
export default function GroupPostCard({
  slug,
  post,
  account,
  token,
  onDelete,
  onApprove,
  onReject,
  onPin,
  onReactionChange,
  onVoteChange,
  onPostUpdated,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [moderating, setModerating] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const isPending = post.status === "pending";
  const groupSlug = post.group?.slug || slug || "";
  const normalizedPost = {
    ...post,
    group: {
      ...(post.group || {}),
      slug: groupSlug,
    },
  };

  const runModeration = async (action) => {
    if (moderating || !action) return;
    setModerating(true);
    try {
      await action(post);
    } finally {
      setModerating(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete?.(post);
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const copyLink = async () => {
    const url = getAbsolutePostUrl(normalizedPost);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      /* clipboard can be unavailable */
    }
  };

  const sharePost = async () => {
    const url = getAbsolutePostUrl(normalizedPost);
    if (!url) return;
    try {
      if (navigator.share) {
        await navigator.share({
          title:
            post.title ||
            (post.group?.name
              ? `Post in ${post.group.name}`
              : "anyBlog group post"),
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
    } catch {
      /* dismissed or unavailable */
    }
  };

  const handleNeedAuth = () => {
    navigate("/signin", {
      state: { from: `${location.pathname}${location.search}` },
    });
  };

  const handleTagClick = (tag) => {
    navigate(`/search?tag=${encodeURIComponent(tag)}`);
  };

  const badges = (
    <>
      {isPending && (
        <span className="group-pending-pill" title="Awaiting admin approval">
          Pending approval
        </span>
      )}
      {post.isPinned && (
        <span className="group-pinned-pill">
          <Pin size={12} aria-hidden="true" />
          Pinned
        </span>
      )}
    </>
  );

  const extraActions = (
    <>
      {post.canApprove && onApprove && (
        <>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => runModeration(onApprove)}
            disabled={moderating}
            title="Approve post"
          >
            <Check size={14} aria-hidden="true" />
            Approve
          </button>
          <button
            type="button"
            className="btn btn-danger-ghost btn-sm"
            onClick={() => runModeration(onReject)}
            disabled={moderating}
            title="Reject post"
          >
            <X size={14} aria-hidden="true" />
            Reject
          </button>
        </>
      )}
      {post.canPin && !isPending && onPin && (
        <button
          type="button"
          className="post-action"
          onClick={() => runModeration(onPin)}
          disabled={moderating}
          aria-label={post.isPinned ? "Unpin post" : "Pin post"}
          title={post.isPinned ? "Unpin post" : "Pin post"}
        >
          {post.isPinned ? <PinOff size={16} /> : <Pin size={16} />}
        </button>
      )}
      {post.canEdit && (
        <button
          type="button"
          className="post-action"
          onClick={() => setEditOpen(true)}
          aria-label="Edit post"
          title="Edit post"
        >
          <Ellipsis size={16} />
        </button>
      )}
      {post.canDelete && onDelete && (
        confirmDelete ? (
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
            className="post-action"
            onClick={() => setConfirmDelete(true)}
            aria-label="Delete post"
            title="Delete post"
          >
            <Trash2 size={16} />
          </button>
        )
      )}
    </>
  );

  return (
    <>
      <PostCard
        post={normalizedPost}
        account={account}
        token={token}
        isRead={false}
        isSaved={false}
        isHidden={false}
        isMuted={false}
        featured={false}
        onSelect={noop}
        onNeedAuth={handleNeedAuth}
        onMarkRead={noop}
        onToggleSaved={noop}
        onHide={noop}
        onUnhide={noop}
        onMute={noop}
        onUnmute={noop}
        onCopyLink={copyLink}
        onShare={sharePost}
        onBlock={noop}
        onTagClick={handleTagClick}
        onFollowingChange={noop}
        onReactionChange={(liked, count) =>
          onReactionChange?.(post, liked, count)
        }
        onVoteChange={(myVote, voteCount) =>
          onVoteChange?.(post, myVote, voteCount)
        }
        badges={badges}
        extraActions={extraActions}
      />

      {editOpen && (
        <GroupModalShell
          title="Edit post"
          onClose={() => setEditOpen(false)}
          className="group-modal-editor"
        >
          <GroupPostComposer
            key={`edit-${post.id}`}
            group={normalizedPost.group}
            account={account}
            token={token}
            editingPost={normalizedPost}
            onUpdated={(updated) => {
              setEditOpen(false);
              onPostUpdated?.(updated);
            }}
            onCancel={() => setEditOpen(false)}
          />
        </GroupModalShell>
      )}
    </>
  );
}
