import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, X } from "lucide-react";
import { reelsApi } from "../../../api/reels.js";
import { buildProfilePath } from "../../../api/postUrl.js";
import CommentItem from "../../PostDetail/components/CommentItem.jsx";
import CommentComposer from "../../PostDetail/components/CommentComposer.jsx";
import {
  countAll,
  removeCommentFromTree,
  updateCommentInTree,
} from "../../PostDetail/utils/commentTree.js";
import { attachCommentAuthor } from "../../PostDetail/utils/commentNormalize.js";
import { errorMessage } from "../../PostDetail/utils/errors.js";

const getResponseData = (response) => response?.data ?? response;

const normalizeReelComment = (node) => {
  const replies = Array.isArray(node?.replies)
    ? node.replies.map(normalizeReelComment)
    : [];
  const likeCount = Number(node?.reactionCount ?? node?.likeCount ?? 0);
  return {
    ...node,
    replies,
    replyCount: Math.max(
      Number(node?.replyCount) || 0,
      countAll(replies)
    ),
    likeCount: Number.isFinite(likeCount) ? Math.max(0, Math.trunc(likeCount)) : 0,
    likedByMe: Boolean(node?.likedByMe),
  };
};

const addReplyToTree = (nodes, parentId, reply) =>
  nodes.map((node) => {
    if (String(node.id) === String(parentId)) {
      return {
        ...node,
        replyCount: (Number(node.replyCount) || 0) + 1,
        replies: [reply, ...(Array.isArray(node.replies) ? node.replies : [])],
      };
    }
    if (node.replies?.length) {
      return {
        ...node,
        replies: addReplyToTree(node.replies, parentId, reply),
      };
    }
    return node;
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
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [deletingCommentId, setDeletingCommentId] = useState("");
  const [newCommentId, setNewCommentId] = useState("");
  const [composerRevision, setComposerRevision] = useState(0);
  const submittingRef = useRef(false);

  const reelId = reel?.id || "";
  const accountProfileUrl = buildProfilePath(account?.username);

  useEffect(() => {
    if (!open || !reelId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    setComments([]);
    setNewComment("");
    setReplyingTo(null);
    setNewCommentId("");
    setComposerRevision((value) => value + 1);

    reelsApi
      .comments(reelId, token)
      .then((res) => {
        if (cancelled) return;
        const data = getResponseData(res);
        const list = data?.comments ?? [];
        setComments(
          Array.isArray(list) ? list.map(normalizeReelComment) : []
        );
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

  const handleAddComment = async (event) => {
    event?.preventDefault();
    const content = newComment.trim();
    if (!content || !account || !token) {
      if (!account || !token) onNeedAuth?.();
      return;
    }
    if (loading || submittingRef.current) return;

    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    try {
      const res = await reelsApi.addComment(reelId, content, null, token);
      const created = getResponseData(res)?.comment ?? getResponseData(res);
      if (!created?.id) throw new Error("Comment could not be created.");
      const saved = normalizeReelComment(attachCommentAuthor(created, account));
      setComments((current) => [...current, saved]);
      setNewComment("");
      setComposerRevision((value) => value + 1);
      setNewCommentId(saved.id);
      onCountChange?.(1);
    } catch (err) {
      setError(err?.message || "Couldn't post your comment.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const submitReply = useCallback(
    async (content, parentId, onSuccess) => {
      if (!token || !account || !reelId || submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      try {
        const res = await reelsApi.addComment(
          reelId,
          content,
          parentId,
          token
        );
        const data = getResponseData(res);
        const created = data?.comment ?? data;
        if (!created?.id) throw new Error("Reply could not be created.");
        const saved = normalizeReelComment(attachCommentAuthor(created, account));
        setComments((current) => addReplyToTree(current, parentId, saved));
        onCountChange?.(1);
        onSuccess?.();
      } catch (err) {
        onToast?.(errorMessage(err));
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [account, onCountChange, onToast, reelId, token]
  );

  const handleEditComment = useCallback(
    async (comment, content) => {
      const text = String(content ?? "").trim();
      if (!comment?.id || !text) return;
      const res = await reelsApi.updateComment(
        reelId,
        comment.id,
        text,
        token
      );
      const updated = getResponseData(res)?.comment ?? getResponseData(res) ?? {};
      const nextContent =
        typeof updated.content === "string" ? updated.content : text;
      const nextUpdatedAt = updated.updatedAt || new Date().toISOString();
      setComments((current) =>
        updateCommentInTree(current, comment.id, {
          content: nextContent,
          updatedAt: nextUpdatedAt,
        })
      );
      return { ...updated, content: nextContent, updatedAt: nextUpdatedAt };
    },
    [reelId, token]
  );

  const handleDeleteComment = useCallback(
    async (comment) => {
      if (!token || !comment?.id || deletingCommentId) return;
      if (!window.confirm("Delete this comment and any replies to it?")) return;
      setDeletingCommentId(comment.id);
      try {
        await reelsApi.deleteComment(reelId, comment.id, token);
        const removedCount = Math.max(1, countAll([comment]));
        setComments((current) => removeCommentFromTree(current, comment.id));
        onCountChange?.(-removedCount);
        setReplyingTo(null);
      } catch (err) {
        onToast?.(errorMessage(err));
      } finally {
        setDeletingCommentId("");
      }
    },
    [deletingCommentId, onCountChange, onToast, reelId, token]
  );

  const handleCommentReactionChange = useCallback(
    (commentId, liked, likeCount) => {
      setComments((current) =>
        updateCommentInTree(current, commentId, {
          likedByMe: liked,
          likeCount,
        })
      );
    },
    []
  );

  const handleReactComment = useCallback(
    async (comment) => {
      const res = await reelsApi.reactComment(reelId, comment.id, token);
      const data = getResponseData(res);
      return {
        liked: Boolean(data?.liked),
        likeCount: Number(data?.reactionCount ?? data?.likeCount ?? 0),
      };
    },
    [reelId, token]
  );

  if (!open || !reel) return null;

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
          <section className="discussion reel-discussion">
            {account && token ? (
              <CommentComposer
                account={account}
                accountProfileUrl={accountProfileUrl}
                newComment={newComment}
                onChange={(event) => setNewComment(event.target.value)}
                onSubmit={handleAddComment}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    handleAddComment(event);
                  }
                }}
                submitting={submitting}
                commentsLoading={loading}
                revision={composerRevision}
              />
            ) : (
              <div className="signin-prompt">
                <p>
                  <button
                    type="button"
                    className="reel-inline-link"
                    onClick={() => onNeedAuth?.()}
                  >
                    Sign in
                  </button>{" "}
                  to join the discussion and reply to people.
                </p>
              </div>
            )}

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

            {!loading && comments.length > 0 && (
              <div className="comment-list">
                {comments.map((comment) => (
                  <CommentItem
                    key={comment.id}
                    postId={reel.id}
                    comment={comment}
                    postAuthorUsername={reel.author?.username}
                    replyingTo={replyingTo}
                    setReplyingTo={setReplyingTo}
                    submitReply={submitReply}
                    account={account}
                    token={token}
                    onNeedAuth={onNeedAuth}
                    onCommentReactionChange={handleCommentReactionChange}
                    deletingCommentId={deletingCommentId}
                    onDeleteComment={handleDeleteComment}
                    onEditComment={handleEditComment}
                    isSubmitting={submitting}
                    isNew={String(comment.id) === String(newCommentId)}
                    onReact={handleReactComment}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
