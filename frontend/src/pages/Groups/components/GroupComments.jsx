import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import CommentComposer from "../../PostDetail/components/CommentComposer.jsx";
import CommentItem from "../../PostDetail/components/CommentItem.jsx";
import PageLoader from "../../../Components/PageLoader.jsx";
import { COMMENT_SORTS } from "../../PostDetail/constants.js";
import { buildProfilePath } from "../../../api/postUrl.js";
import { groupsApi } from "../../../api/groups.js";
import { notifyGroupFeedChanged } from "../hooks/usePublicGroupPosts.js";
import { errorMessage } from "../../PostDetail/utils/errors.js";
import {
  countAll,
  getReplyCount,
  removeCommentFromTree,
  sortRepliesNewestFirst,
  updateCommentInTree,
} from "../../PostDetail/utils/commentTree.js";

const getCommentTime = (comment) => {
  const timestamp = new Date(comment?.createdAt || 0).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const normalizeNode = (comment) => {
  const replied = Array.isArray(comment?.replies) ? comment.replies : [];
  return {
    ...comment,
    replies: replied.map(normalizeNode),
    replyCount:
      comment?.replyCount !== undefined
        ? Number(comment.replyCount) || 0
        : replied.length,
    likeCount: Number(comment?.likeCount) || 0,
    likedByMe: Boolean(comment?.likedByMe),
    repliesHasMore: Boolean(comment?.repliesHasMore),
    repliesNextCursor: comment?.repliesNextCursor ?? null,
  };
};

const addReplyToTree = (nodes, parentId, reply) =>
  nodes.map((node) => {
    if (String(node.id) === String(parentId)) {
      return {
        ...node,
        replyCount: getReplyCount(node) + 1,
        replies: [reply, ...(node.replies || [])],
      };
    }
    if (node.replies?.length) {
      return { ...node, replies: addReplyToTree(node.replies, parentId, reply) };
    }
    return node;
  });

export default function GroupComments({
  slug,
  postId,
  token,
  account,
  canInteract,
  onCommentDelta,
}) {
  const navigate = useNavigate();
  const requestKey = `${slug || ""}\u0000${postId || ""}\u0000${token || ""}`;
  const [comments, setComments] = useState([]);
  const [requestState, setRequestState] = useState({
    key: null,
    loading: true,
    error: "",
  });
  const loading =
    requestState.key === requestKey ? requestState.loading : true;
  const error = requestState.key === requestKey ? requestState.error : "";
  const [commentSort, setCommentSort] = useState("newest");
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [deletingCommentId, setDeletingCommentId] = useState("");
  const [composerRevision, setComposerRevision] = useState(0);
  const [newCommentId, setNewCommentId] = useState(null);
  const submittingRef = useRef(false);

  const returnToPost = `/groups/${encodeURIComponent(slug || "")}`;
  const accountProfileUrl = buildProfilePath(account?.username);

  useEffect(() => {
    const controller = new AbortController();
    groupsApi
      .comments(slug, postId, token, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        const data = res?.data ?? res;
        const list = Array.isArray(data?.comments) ? data.comments : [];
        setComments(sortRepliesNewestFirst(list.map(normalizeNode)));
        setRequestState({ key: requestKey, loading: false, error: "" });
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        setRequestState({
          key: requestKey,
          loading: false,
          error: err?.message || "Couldn't load comments.",
        });
      });
    return () => controller.abort();
  }, [slug, postId, token, requestKey]);

  const sortedComments = useMemo(() => {
    const list = [...comments];
    if (commentSort === "oldest") {
      list.sort((a, b) => getCommentTime(a) - getCommentTime(b));
    } else if (commentSort === "replies") {
      list.sort(
        (a, b) =>
          getReplyCount(b) - getReplyCount(a) ||
          getCommentTime(b) - getCommentTime(a)
      );
    } else {
      list.sort((a, b) => getCommentTime(b) - getCommentTime(a));
    }
    return list;
  }, [comments, commentSort]);

  const totalComments = useMemo(() => countAll(comments), [comments]);
  const topLevelTotal = comments.length;

  const needAuth = useCallback(() => {
    navigate("/signin", { state: { from: returnToPost } });
  }, [navigate, returnToPost]);

  const handleAddComment = async (event) => {
    event?.preventDefault();
    const text = newComment.trim();
    if (
      !text ||
      !token ||
      !account ||
      loading ||
      submittingRef.current ||
      !canInteract
    ) {
      return;
    }
    submittingRef.current = true;
    setRequestState((current) =>
      current.error ? { ...current, error: "" } : current
    );

    const tempId = `temp-${Date.now()}`;
    const optimistic = normalizeNode({
      id: tempId,
      parentId: null,
      content: text,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      author: {
        id: account.id,
        username: account.username,
        displayName: account.displayName,
        avatarUrl: account.avatarUrl,
      },
      replyCount: 0,
      likeCount: 0,
      likedByMe: false,
      replies: [],
      repliesHasMore: false,
      repliesNextCursor: null,
      canEdit: false,
      canDelete: false,
      _optimistic: true,
    });

    setComments((prev) => [...prev, optimistic]);
    setNewComment("");
    setSubmitting(true);

    try {
      const res = await groupsApi.createComment(
        slug,
        postId,
        { content: text },
        token
      );
      const comment = res?.data?.comment ?? res?.comment;
      const saved = normalizeNode({
        ...comment,
        author: comment?.author ?? optimistic.author,
      });
      setComments((prev) =>
        prev.map((item) => (item.id === tempId ? saved : item))
      );
      setComposerRevision((prev) => prev + 1);
      setNewCommentId(saved.id);
      onCommentDelta?.(1);
      notifyGroupFeedChanged();
    } catch (err) {
      setComments((prev) => prev.filter((item) => item.id !== tempId));
      setNewComment(text);
      window.alert(errorMessage(err));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const submitReply = async (content, parentId, onSuccess) => {
    if (!token || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await groupsApi.createComment(
        slug,
        postId,
        { content, parentId },
        token
      );
      const reply = res?.data?.comment ?? res?.comment;
      if (!reply) return;
      const savedReply = normalizeNode(reply);
      setComments((prev) => addReplyToTree(prev, parentId, savedReply));
      onCommentDelta?.(1);
      notifyGroupFeedChanged();
      onSuccess?.();
    } catch (err) {
      window.alert(errorMessage(err));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleEditComment = async (comment, content) => {
    const text = String(content ?? "").trim();
    if (!comment?.id || !text) return;
    if (!token) throw new Error("You need to sign in to edit this comment.");
    const res = await groupsApi.updateComment(
      slug,
      postId,
      comment.id,
      { content: text },
      token
    );
    const updated = res?.data?.comment ?? res?.comment ?? {};
    const nextContent =
      typeof updated.content === "string" ? updated.content : text;
    const nextUpdatedAt = updated.updatedAt || new Date().toISOString();
    setComments((prev) =>
      updateCommentInTree(prev, comment.id, {
        content: nextContent,
        updatedAt: nextUpdatedAt,
      })
    );
    notifyGroupFeedChanged();
    return { ...updated, content: nextContent, updatedAt: nextUpdatedAt };
  };

  const handleDeleteComment = async (comment) => {
    if (!token || deletingCommentId) return;
    if (!window.confirm("Delete this comment and any replies to it?")) return;
    setDeletingCommentId(comment.id);
    const removedCount = Math.max(1, countAll([comment]));
    try {
      await groupsApi.deleteComment(slug, postId, comment.id, token);
      setComments((prev) => removeCommentFromTree(prev, comment.id));
      onCommentDelta?.(-removedCount);
      notifyGroupFeedChanged();
    } catch (err) {
      window.alert(errorMessage(err));
    } finally {
      setDeletingCommentId("");
    }
  };

  const handleCommentReactionChange = useCallback(
    (commentId, liked, likeCount) => {
      setComments((prev) =>
        updateCommentInTree(prev, commentId, { likedByMe: liked, likeCount })
      );
    },
    []
  );

  const handleReactComment = useCallback(
    async (comment) => {
      const res = await groupsApi.toggleCommentReaction(
        slug,
        postId,
        comment.id,
        token
      );
      notifyGroupFeedChanged();
      return res?.data ?? res;
    },
    [slug, postId, token]
  );

  return (
    <section className="discussion group-discussion" id="group-comments">
      <div className="discussion-head">
        <h3>Discussion</h3>
        <span className="discussion-count">{totalComments}</span>
        {(topLevelTotal > 1 || commentSort !== "newest") && (
          <div className="comment-sort" role="group" aria-label="Sort comments">
            {COMMENT_SORTS.map((item) => (
              <button
                key={item.value}
                type="button"
                className={commentSort === item.value ? "active" : ""}
                onClick={() => setCommentSort(item.value)}
                aria-pressed={commentSort === item.value}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <p className="group-inline-error" role="alert">
          {error}
        </p>
      )}

      {account ? (
        canInteract ? (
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
            <p>Join this group to comment on posts and reply to people.</p>
          </div>
        )
      ) : (
        <div className="signin-prompt">
          <p>
            <Link to="/signin" state={{ from: returnToPost }}>
              Sign in
            </Link>{" "}
            to join the discussion, or{" "}
            <Link to="/signup" state={{ from: returnToPost }}>
              create an account
            </Link>
            .
          </p>
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading comments…" />
      ) : sortedComments.length === 0 ? (
        <p className="muted">No comments yet. Start the conversation!</p>
      ) : (
        <div className="comment-list">
          {sortedComments.map((comment) => (
            <CommentItem
              key={comment.id}
              postId={postId}
              comment={comment}
              replyingTo={replyingTo}
              setReplyingTo={setReplyingTo}
              submitReply={submitReply}
              account={account}
              token={token}
              onNeedAuth={needAuth}
              onCommentReactionChange={handleCommentReactionChange}
              deletingCommentId={deletingCommentId}
              onDeleteComment={handleDeleteComment}
              onEditComment={handleEditComment}
              isSubmitting={submitting}
              onReact={handleReactComment}
              isNew={comment.id === newCommentId}
            />
          ))}
        </div>
      )}
    </section>
  );
}
