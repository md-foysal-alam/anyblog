import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Send } from "lucide-react";
import MarkdownCommentEditor from "../../PostDetail/components/MarkdownCommentEditor.jsx";
import { groupsApi } from "../../../api/groups.js";
import { getAvatarUrl } from "../../../utils/avatar.js";
import GroupCommentItem from "./GroupCommentItem.jsx";

const countTree = (nodes = []) =>
  nodes.reduce(
    (total, node) =>
      total + 1 + countTree(Array.isArray(node.replies) ? node.replies : []),
    0
  );

const mapTree = (nodes, targetId, updater) =>
  nodes.map((node) => {
    if (node.id === targetId) return updater(node);
    const replies = Array.isArray(node.replies) ? node.replies : [];
    if (replies.length === 0) return node;
    const nextReplies = mapTree(replies, targetId, updater);
    return nextReplies === replies ? node : { ...node, replies: nextReplies };
  });

const removeFromTree = (nodes, targetId) =>
  nodes
    .filter((node) => node.id !== targetId)
    .map((node) => {
      const replies = Array.isArray(node.replies) ? node.replies : [];
      if (replies.length === 0) return node;
      return { ...node, replies: removeFromTree(replies, targetId) };
    });

const insertReply = (nodes, parentId, reply) =>
  nodes.map((node) => {
    if (node.id === parentId) {
      const replies = Array.isArray(node.replies) ? node.replies : [];
      return {
        ...node,
        replies: [...replies, reply],
        replyCount: (node.replyCount || 0) + 1,
      };
    }
    const replies = Array.isArray(node.replies) ? node.replies : [];
    if (replies.length === 0) return node;
    return { ...node, replies: insertReply(replies, parentId, reply) };
  });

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
    event?.preventDefault();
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

  const handleReply = async (parentId, text) => {
    const res = await groupsApi.createComment(
      slug,
      postId,
      { content: text, parentId },
      token
    );
    const reply = res?.data?.comment ?? res?.comment;
    if (reply) {
      setComments((current) => insertReply(current, parentId, reply));
      onCommentDelta?.(1);
    }
    return reply;
  };

  const handleEdit = async (comment, text) => {
    const res = await groupsApi.updateComment(
      slug,
      postId,
      comment.id,
      { content: text },
      token
    );
    const updated = res?.data?.comment ?? res?.comment;
    setComments((current) =>
      mapTree(current, comment.id, (node) => ({
        ...node,
        content: updated?.content ?? text,
        updatedAt: updated?.updatedAt ?? new Date().toISOString(),
      }))
    );
  };

  const handleDelete = async (comment) => {
    await groupsApi.deleteComment(slug, postId, comment.id, token);
    const removed = countTree([comment]);
    setComments((current) => removeFromTree(current, comment.id));
    onCommentDelta?.(-removed);
  };

  const handleReact = async (comment) => {
    const res = await groupsApi.toggleCommentReaction(
      slug,
      postId,
      comment.id,
      token
    );
    const data = res?.data ?? res;
    setComments((current) =>
      mapTree(current, comment.id, (node) => ({
        ...node,
        likedByMe: Boolean(data?.liked),
        likeCount: Number(data?.likeCount) || 0,
      }))
    );
  };

  return (
    <div className="group-comments">
      {loading ? (
        <p className="group-muted-note">Loading comments…</p>
      ) : comments.length === 0 ? (
        <p className="group-muted-note">No comments yet. Start the conversation.</p>
      ) : (
        <ul className="group-comment-list">
          {comments.map((comment) => (
            <GroupCommentItem
              key={comment.id}
              comment={comment}
              account={account}
              canInteract={canInteract}
              onReply={handleReply}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onReact={handleReact}
            />
          ))}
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
          <div className="group-comment-composer">
            <MarkdownCommentEditor
              compact
              rows={2}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder="Write a comment… Markdown supported"
              ariaLabel="Write a comment"
              disabled={submitting}
              maxLength={2000}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  submit(event);
                }
              }}
            />
            <div className="group-comment-composer-foot">
              <span className="group-muted-note">
                Markdown supported · Ctrl + Enter to send
              </span>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={submitting || !content.trim()}
              >
                <Send size={14} aria-hidden="true" />
                {submitting ? "Posting…" : "Send"}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
