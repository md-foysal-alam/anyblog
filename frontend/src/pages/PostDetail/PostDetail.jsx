// Copyright 2026 Foysal Alam Rohan
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Heart,
  Link2,
  MessageCircleMore,
  Pencil,
  Share2,
  Trash2,
} from "lucide-react";

import { postApi } from "../../api/posts.js";
import { getVideoPosterUrl } from "../../api/mediaUrl.js";
import { buildPostPath, buildProfilePath, getPostUrl } from "../../api/postUrl.js";

import ReactButton from "../Feed/components/ReactButton.jsx";
import VoteRail from "../Feed/components/VoteRail.jsx";

import FollowButton from "../../Components/FollowButton.jsx";
import MediaGallery from "../../Components/MediaGallery.jsx";
import MarkdownContent from "../../Components/MarkdownContent.jsx";
import MarkdownCommentEditor from "./components/MarkdownCommentEditor.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import SmartLoader from "../../Components/SmartLoader.jsx";
import Header from "../../Components/Header.jsx";

import { useAuth } from "../../context/AuthContext.jsx";
import useGlobalSettings from "../../context/useGlobalSettings.js";

import { extractPosts, getAvatarUrl, getTags, getTimestamp } from "../Feed/utils.js";

import "./PostDetail.css";

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

const SAVED_POSTS_KEY = "anyblog:saved-posts";

const SITE_URL = (
  import.meta.env.VITE_SITE_URL || "https://anyblog.cardostation.site"
).replace(/\/+$/, "");

const DEFAULT_TITLE = "anyBlog: write, publish, and share your stories";

const DEFAULT_DESCRIPTION =
  "anyBlog is a simple place to write stories, publish them, and share your public profile with anyone.";

/*
 * Newest is the default sorting option.
 *
 * Users can still manually select:
 * - Newest
 * - Oldest
 * - Most replies
 */
const COMMENT_SORTS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "replies", label: "Most replies" },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const setMetaContent = (attribute, name, content) => {
  let meta = document.head.querySelector(
    `meta[${attribute}="${name}"]`
  );

  if (!content) {
    meta?.remove();
    return;
  }

  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attribute, name);
    document.head.appendChild(meta);
  }

  meta.setAttribute("content", content);
};

const setCanonicalUrl = (url) => {
  let link = document.head.querySelector(
    'link[rel="canonical"]'
  );

  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }

  link.href = url;
};

const removeCanonicalUrl = () =>
  document.head
    .querySelector('link[rel="canonical"]')
    ?.remove();

const avatarUrl = (user) =>
  user?.avatarUrl ||
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    user?.displayName || user?.username || "user"
  )}&background=af6a51&color=fff`;

const formatDate = (iso) => {
  const date = new Date(iso);

  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
};

const timeAgo = (iso) => {
  const timestamp = new Date(iso).getTime();

  if (Number.isNaN(timestamp)) return "";

  const minutes = Math.floor(
    (Date.now() - timestamp) / 60_000
  );

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);

  if (days < 7) return `${days}d ago`;

  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const readStored = (key, fallback) => {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};

const writeStored = (key, value) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage may be disabled by the browser.
  }
};

const isPostSaved = (postId) => {
  try {
    const stored = JSON.parse(
      readStored(SAVED_POSTS_KEY, "[]")
    );

    return (
      Array.isArray(stored) &&
      stored.map(String).includes(String(postId))
    );
  } catch {
    return false;
  }
};

const errorMessage = (error) =>
  error?.message || "Something went wrong. Please try again.";

const countAll = (nodes = []) =>
  nodes.reduce(
    (sum, node) =>
      sum + 1 + countAll(node.replies || []),
    0
  );

const removeCommentFromTree = (nodes, commentId) => {
  const walk = (list) => {
    let directRemoved = false;
    let anyRemoved = false;
    const next = [];

    for (const node of list) {
      if (String(node.id) === String(commentId)) {
        directRemoved = true;
        anyRemoved = true;
        continue;
      }

      const child = walk(node.replies || []);

      if (!child.anyRemoved) {
        next.push(node);
        continue;
      }

      anyRemoved = true;

      const replies = child.nodes;
      const currentCount = getReplyCount(node);
      const replyCount = child.directRemoved
        ? Math.max(0, currentCount - 1)
        : currentCount;

      next.push({
        ...node,
        replies,
        replyCount,
        repliesHasMore:
          replyCount > replies.length
            ? node.repliesHasMore !== false
            : false,
      });
    }

    return { nodes: next, directRemoved, anyRemoved };
  };

  return walk(nodes).nodes;
};

const updateCommentInTree = (nodes, commentId, updates) =>
  nodes.map((node) => {
    if (String(node.id) === String(commentId)) {
      return { ...node, ...updates };
    }

    if (node.replies?.length) {
      return {
        ...node,
        replies: updateCommentInTree(
          node.replies,
          commentId,
          updates
        ),
      };
    }

    return node;
  });

const getResponseData = (response) =>
  response?.data ?? response;

const getCommentTime = (comment) => {
  const timestamp = new Date(
    comment?.createdAt || 0
  ).getTime();

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const isCommentEdited = (comment) => {
  const created = new Date(
    comment?.createdAt || 0
  ).getTime();
  const updated = new Date(
    comment?.updatedAt || comment?.createdAt || 0
  ).getTime();

  return (
    Number.isFinite(created) &&
    Number.isFinite(updated) &&
    updated > created
  );
};

const getReplyCount = (comment) => {
  const count = Number(comment?.replyCount);

  return comment?.replyCount !== undefined &&
    Number.isFinite(count)
    ? Math.max(0, Math.trunc(count))
    : countAll(comment?.replies || []);
};

const attachCommentAuthor = (comment, account) => ({
  ...comment,
  author: comment.author || {
    id: comment.authorId ?? account?.id,
    username: account?.username,
    displayName: account?.displayName,
    avatarUrl: account?.avatarUrl,
  },
});

const normalizeCommentNode = (node) => {
  const replies = Array.isArray(node?.replies)
    ? node.replies.map(normalizeCommentNode)
    : [];
  const count = Number(node?.replyCount);
  const likeCount = Number(node?.likeCount);

  return {
    ...node,
    replies,
    replyCount:
      node?.replyCount !== undefined && Number.isFinite(count)
        ? Math.max(0, Math.trunc(count))
        : countAll(replies),
    likeCount: Number.isFinite(likeCount)
      ? Math.max(0, Math.trunc(likeCount))
      : 0,
    likedByMe: Boolean(node?.likedByMe),
    repliesHasMore: Boolean(node?.repliesHasMore),
    repliesNextCursor: node?.repliesNextCursor || null,
  };
};

/*
 * The API returns two totals:
 * - total:    top-level comments only (paging + sort controls)
 * - totalAll: every comment on the post, replies included
 *             (comment icon + Discussion count)
 */
const toTotal = (value) => {
  if (value == null) return null;

  const number = Number(value);

  return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : null;
};

const normalizeCommentPage = (data) => {
  if (Array.isArray(data)) {
    return {
      comments: data.map(normalizeCommentNode),
      total: null,
      totalAll: null,
      hasMore: false,
      nextCursor: null,
    };
  }

  const list = Array.isArray(data?.comments)
    ? data.comments
    : [];

  return {
    comments: list.map(normalizeCommentNode),
    total: toTotal(data?.total),
    totalAll: toTotal(data?.totalAll),
    hasMore: Boolean(data?.hasMore),
    nextCursor: data?.nextCursor || null,
  };
};

/*
 * Replies are always shown newest first. Top-level comments keep
 * the order returned by the API for the selected sort.
 */
const sortRepliesNewestFirst = (nodes = []) =>
  nodes.map((node) => ({
    ...node,
    replies: sortRepliesNewestFirst(
      [...(node.replies || [])].sort(
        (a, b) => getCommentTime(b) - getCommentTime(a)
      )
    ),
  }));

const attachRepliesToTree = (nodes, parentId, page) =>
  nodes.map((node) => {
    if (String(node.id) === String(parentId)) {
      const existing = node.replies || [];
      const existingIds = new Set(
        existing.map((reply) => String(reply.id))
      );
      const incoming = page.comments.filter(
        (reply) => !existingIds.has(String(reply.id))
      );

      return {
        ...node,
        replies: [...existing, ...incoming],
        repliesHasMore: page.hasMore,
        repliesNextCursor: page.nextCursor || null,
      };
    }

    if (node.replies?.length) {
      return {
        ...node,
        replies: attachRepliesToTree(
          node.replies,
          parentId,
          page
        ),
      };
    }

    return node;
  });

/* ------------------------------------------------------------------ */
/* Comment reaction button                                             */
/* ------------------------------------------------------------------ */

function CommentReactButton({
  postId,
  comment,
  account,
  token,
  onNeedAuth,
  onChange,
}) {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const liked = Boolean(comment.likedByMe);
  const count = Math.max(0, Number(comment.likeCount) || 0);

  const handleClick = async (event) => {
    event.stopPropagation();

    if (!account) {
      onNeedAuth?.();
      return;
    }

    if (busyRef.current || comment._optimistic) return;

    const previousLiked = liked;
    const previousCount = count;
    const nextLiked = !previousLiked;
    const nextCount = Math.max(
      0,
      previousCount + (nextLiked ? 1 : -1)
    );

    setBusy(true);
    busyRef.current = true;
    onChange?.(comment.id, nextLiked, nextCount);

    try {
      const response = await postApi.reactToComment(
        postId,
        comment.id,
        token
      );
      const data = response?.data ?? response;

      onChange?.(
        comment.id,
        Boolean(data?.liked),
        Number(data?.likeCount ?? 0)
      );
    } catch (error) {
      onChange?.(comment.id, previousLiked, previousCount);
      window.alert(errorMessage(error));
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  };

  const label = liked
    ? "Unlike this comment"
    : "Like this comment";

  return (
    <button
      type="button"
      className={`comment-like-btn ${
        liked ? "liked" : ""
      }`}
      onClick={handleClick}
      disabled={busy || comment._optimistic}
      aria-pressed={liked}
      aria-label={label}
      title={`${label}${
        count > 0 ? ` · ${count} likes` : ""
      }`}
    >
      <Heart
        size={14}
        fill={liked ? "currentColor" : "none"}
      />
      <span>{liked ? "Liked" : "Like"}</span>
      {count > 0 && (
        <span className="comment-like-count">
          {count}
        </span>
      )}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Comment node                                                        */
/* ------------------------------------------------------------------ */

function CommentItem({
  postId,
  comment,
  postAuthorUsername,
  replyingTo,
  setReplyingTo,
  submitReply,
  account,
  token,
  onNeedAuth,
  onCommentReactionChange,
  deletingCommentId,
  onDeleteComment,
  onEditComment,
  onLoadReplies,
  isSubmitting,
  isNew = false,
  registerRef,
  depth = 0,
}) {
  const [replyText, setReplyText] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [loadingReplies, setLoadingReplies] =
    useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(
    comment.content || ""
  );
  const [savingEdit, setSavingEdit] = useState(false);

  const isReplying = replyingTo === comment.id;

  const replyCount = getReplyCount(comment);
  const loadedReplies = comment.replies?.length || 0;
  const remainingReplies = Math.max(
    replyCount - loadedReplies,
    0
  );

  const loadRepliesLabel =
    loadedReplies === 0
      ? `View ${remainingReplies || replyCount} ${
          (remainingReplies || replyCount) === 1
            ? "reply"
            : "replies"
        }`
      : remainingReplies > 0
        ? `View ${remainingReplies} more ${
            remainingReplies === 1 ? "reply" : "replies"
          }`
        : "View more replies";

  const handleLoadReplies = async () => {
    if (loadingReplies || !onLoadReplies) return;

    setLoadingReplies(true);

    try {
      await onLoadReplies(comment);
    } catch (error) {
      window.alert(errorMessage(error));
    } finally {
      setLoadingReplies(false);
    }
  };

  const isPostAuthor =
    postAuthorUsername &&
    comment.author?.username === postAuthorUsername;

  const commentAuthorName =
    comment.author?.displayName ||
    comment.author?.username ||
    "…";
  const commentAuthorProfileUrl = buildProfilePath(
    comment.author?.username
  );

  const canManage =
    account?.id &&
    account.id === comment.author?.id &&
    !comment._optimistic;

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

    if (
      savingEdit ||
      !text ||
      !canManage ||
      !onEditComment
    ) {
      return;
    }

    if (text === String(comment.content || "").trim()) {
      setEditing(false);
      return;
    }

    setSavingEdit(true);

    try {
      await onEditComment(comment, text);
      setEditing(false);
    } catch (error) {
      window.alert(errorMessage(error));
    } finally {
      setSavingEdit(false);
    }
  };

  const editAction = canManage && (
    <button
      type="button"
      className="comment-edit-btn"
      onClick={startEdit}
      disabled={savingEdit || deletingCommentId === comment.id}
      aria-label={`Edit comment by ${
        comment.author?.displayName ||
        comment.author?.username ||
        "you"
      }`}
    >
      <Pencil size={14} />
      Edit
    </button>
  );

  const deleteAction = canManage && (
    <button
      type="button"
      className="comment-delete-btn"
      onClick={() => onDeleteComment(comment)}
      disabled={deletingCommentId === comment.id || savingEdit}
      aria-label={`Delete comment by ${
        comment.author?.displayName ||
        comment.author?.username ||
        "you"
      }`}
    >
      <Trash2 size={14} />

      {deletingCommentId === comment.id
        ? "Deleting…"
        : "Delete"}
    </button>
  );

  const handleReplySubmit = (event) => {
    event.preventDefault();

    const text = replyText.trim();

    if (!text) return;

    submitReply(text, comment.id, () => {
      setReplyText("");
      setReplyingTo(null);
    });
  };

  return (
    <div
      className={`comment ${isNew ? "comment-new" : ""} ${
        comment._optimistic ? "comment-pending" : ""
      } ${collapsed ? "collapsed" : ""} ${
        depth >= 2 ? "deep" : ""
      }`}
      ref={isNew ? registerRef : undefined}
    >
      <div className="comment-rail">
        {commentAuthorProfileUrl ? (
          <Link
            to={commentAuthorProfileUrl}
            className="comment-avatar-link"
            aria-label={`Visit ${commentAuthorName}'s profile`}
          >
            <img
              src={avatarUrl(comment.author)}
              alt=""
              className="comment-avatar"
            />
          </Link>
        ) : (
          <img
            src={avatarUrl(comment.author)}
            alt=""
            className="comment-avatar"
          />
        )}

        {!collapsed && (
          <button
            type="button"
            className="thread-line"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse thread"
            title="Collapse thread"
          />
        )}
      </div>

      <div className="comment-main">
        <div className="comment-box">
          <div className="comment-meta">
            {commentAuthorProfileUrl ? (
              <Link
                to={commentAuthorProfileUrl}
                className="comment-author comment-author-link"
              >
                {commentAuthorName}
              </Link>
            ) : (
              <span className="comment-author">
                {commentAuthorName}
              </span>
            )}

            {isPostAuthor && (
              <span className="post-author-tag">
                Author
              </span>
            )}

            <span className="comment-date">
              {timeAgo(comment.createdAt)}
            </span>

            {isCommentEdited(comment) && (
              <span
                className="comment-edited"
                title={
                  comment.updatedAt
                    ? `Edited ${timeAgo(comment.updatedAt)}`
                    : "Edited"
                }
              >
                edited
              </span>
            )}

            {comment._optimistic && (
              <span className="comment-pending-tag">
                sending…
              </span>
            )}
          </div>

          {collapsed ? (
            <div className="comment-actions">
              <button
                type="button"
                className="collapse-btn"
                onClick={() => setCollapsed(false)}
              >
                <ChevronRight />

                Expand

                {replyCount > 0 && (
                  <span className="collapsed-summary">
                    · {replyCount}{" "}
                    {replyCount === 1 ? "reply" : "replies"}
                  </span>
                )}
              </button>

              {editAction}
              {deleteAction}
            </div>
          ) : editing ? (
            <form
              className="comment-edit-form"
              onSubmit={handleEditSubmit}
            >
              <MarkdownCommentEditor
                autoFocus
                rows={3}
                value={editText}
                onChange={(event) =>
                  setEditText(event.target.value)
                }
                disabled={savingEdit}
                onKeyDown={(event) => {
                  if (
                    event.key === "Escape" &&
                    !savingEdit
                  ) {
                    event.preventDefault();
                    cancelEdit();
                  }

                  if (
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey)
                  ) {
                    handleEditSubmit(event);
                  }
                }}
                placeholder="Edit your comment… Markdown supported"
                ariaLabel="Edit comment"
              />

              <div className="comment-edit-actions">
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={
                    savingEdit ||
                    !editText.trim() ||
                    editText.trim() ===
                      String(comment.content || "").trim()
                  }
                >
                  {savingEdit ? "Saving…" : "Save changes"}
                </button>

                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={cancelEdit}
                  disabled={savingEdit}
                >
                  Cancel
                </button>

                <span className="comment-edit-hint">
                  Markdown supported · Esc to cancel
                </span>
              </div>
            </form>
          ) : (
            <>
              <div className="comment-body">
                <MarkdownContent
                  content={comment.content}
                  className="comment-markdown"
                />
              </div>

              <div className="comment-actions">
                <CommentReactButton
                  postId={postId}
                  comment={comment}
                  account={account}
                  token={token}
                  onNeedAuth={onNeedAuth}
                  onChange={onCommentReactionChange}
                />

                <button
                  type="button"
                  onClick={() =>
                    setReplyingTo(
                      isReplying ? null : comment.id
                    )
                  }
                  className="reply-btn"
                  disabled={comment._optimistic}
                >
                  {isReplying ? "Cancel" : "Reply"}
                </button>

                {editAction}

                {deleteAction}

                <button
                  type="button"
                  className="collapse-btn"
                  onClick={() => setCollapsed(true)}
                  aria-label="Collapse thread"
                >
                  <ChevronDown />
                  Collapse
                </button>
              </div>
            </>
          )}
        </div>

        {!collapsed && isReplying && (
          <form
            onSubmit={handleReplySubmit}
            className="reply-form"
          >
            <MarkdownCommentEditor
              autoFocus
              compact
              rows={2}
              value={replyText}
              onChange={(event) =>
                setReplyText(event.target.value)
              }
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  (event.metaKey || event.ctrlKey)
                ) {
                  handleReplySubmit(event);
                }
              }}
              placeholder="Write a reply… Markdown supported"
              ariaLabel="Write a reply"
            />

            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={
                isSubmitting || !replyText.trim()
              }
            >
              Send
            </button>
          </form>
        )}

        {!collapsed && comment.replies?.length > 0 && (
          <div className="reply-list">
            {comment.replies.map((reply) => (
              <CommentItem
                key={reply.id}
                postId={postId}
                comment={reply}
                postAuthorUsername={postAuthorUsername}
                replyingTo={replyingTo}
                setReplyingTo={setReplyingTo}
                submitReply={submitReply}
                account={account}
                token={token}
                onNeedAuth={onNeedAuth}
                onCommentReactionChange={
                  onCommentReactionChange
                }
                deletingCommentId={deletingCommentId}
                onDeleteComment={onDeleteComment}
                onEditComment={onEditComment}
                onLoadReplies={onLoadReplies}
                isSubmitting={isSubmitting}
                depth={depth + 1}
              />
            ))}
          </div>
        )}

        {!collapsed && comment.repliesHasMore && (
          <button
            type="button"
            className="load-replies-btn"
            onClick={handleLoadReplies}
            disabled={loadingReplies}
          >
            {loadingReplies
              ? "Loading replies…"
              : loadRepliesLabel}
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Post detail page                                                    */
/* ------------------------------------------------------------------ */

export default function PostDetail() {
  // Public route:
  // /:username/post/:slug

  const { username: routeUsername, slug } = useParams();

  const urlUsername = String(routeUsername ?? "")
    .trim()
    .toLowerCase();

  const {
    account,
    token,
    loading: authLoading,
  } = useAuth();

  const {
    settings,
    updateSettings,
  } = useGlobalSettings();

  const navigate = useNavigate();
  const location = useLocation();

  const backToFeed = useCallback(
    (event) => {
      if (location.state?.fromFeed) {
        event.preventDefault();
        navigate(-1);
      }
    },
    [location.state, navigate]
  );

  /* ------------------------- Post state ------------------------- */

  const [post, setPost] = useState(null);

  const [relatedResult, setRelatedResult] = useState({
    postId: "",
    attempt: -1,
    posts: [],
    error: "",
  });

  const [relatedRetry, setRelatedRetry] = useState(0);

  /* ------------------------- Comment state ------------------------- */

  const [comments, setComments] = useState([]);

  const [commentsLoading, setCommentsLoading] =
    useState(true);

  const [commentsLoadingMore, setCommentsLoadingMore] =
    useState(false);

  const [commentsHasMore, setCommentsHasMore] =
    useState(false);

  const [commentsNextCursor, setCommentsNextCursor] =
    useState(null);

  /*
   * commentsTotal: EVERY comment on the post (top-level + replies).
   *                Drives the comment icon and the Discussion count.
   * topLevelTotal: top-level comments only.
   *                Drives paging-related UI such as the sort buttons.
   */
  const [commentsTotal, setCommentsTotal] = useState(0);

  const [topLevelTotal, setTopLevelTotal] = useState(0);

  const [newComment, setNewComment] = useState("");

  const [commentComposerRevision, setCommentComposerRevision] =
    useState(0);

  const [replyingTo, setReplyingTo] = useState(null);

  const [submitting, setSubmitting] = useState(false);

  const [deletingCommentId, setDeletingCommentId] =
    useState(null);

  const [newCommentId, setNewCommentId] = useState(null);

  /*
   * IMPORTANT:
   * Newest is the default sorting option.
   */
  const [commentSort, setCommentSort] = useState("newest");

  /* ------------------------- Loading state ------------------------- */

  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState("");

  /* ------------------------- Reading experience ------------------------- */

  const [scrollProgress, setScrollProgress] = useState(0);

  const [copied, setCopied] = useState(false);

  const [readTime, setReadTime] = useState(1);

  const [saved, setSaved] = useState(false);

  /* ------------------------- Reader customizer ------------------------- */

  const [showSettings, setShowSettings] = useState(false);

  const theme = settings.theme;

  const fontSize = settings.readerFontSize;

  const fontFamily =
    settings.readerFontFamily === "sans"
      ? "var(--font-sans)"
      : "var(--font-serif)";

  /* ------------------------- Refs ------------------------- */

  const newCommentRef = useRef(null);

  const settingsRef = useRef(null);

  const copiedTimerRef = useRef(null);

  const submittingRef = useRef(false);

  const loadedRef = useRef(null);

  const commentsRequestIdRef = useRef(0);

  // { username, slug, token } of the story currently on screen.

  /* ---------------------------------------------------------------- */
  /* URL and post calculations                                         */
  /* ---------------------------------------------------------------- */

  const postMatchesUrl = Boolean(
    post &&
      post.slug === slug &&
      String(post.author?.username ?? "").toLowerCase() ===
        urlUsername
  );

  const canonicalPath = useMemo(() => {
    if (post?.slug) {
      const path = getPostUrl(post);

      if (path) return path;
    }

    return buildPostPath(routeUsername, slug) ?? "/";
  }, [post, routeUsername, slug]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") {
      return canonicalPath;
    }

    return new URL(
      canonicalPath,
      window.location.origin
    ).toString();
  }, [canonicalPath]);

  const tweetUrl = useMemo(
    () =>
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(
        post?.title || ""
      )}&url=${encodeURIComponent(shareUrl)}`,
    [post?.title, shareUrl]
  );

  const internalPostId = post?.id;

  /*
   * Never show fewer comments than are already on screen, even if
   * the server total is briefly stale (for example right after a
   * new comment or reply is added).
   */
  const loadedCommentCount = useMemo(
    () => countAll(comments),
    [comments]
  );

  const totalComments = Math.max(
    commentsTotal,
    loadedCommentCount
  );

  /* ---------------------------------------------------------------- */
  /* SEO metadata                                                      */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (!post) return undefined;

    const description = String(
      post.content || post.title || ""
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);

    const title = `${post.title || "Untitled story"} | anyBlog`;

    const mediaItems = Array.isArray(post.media)
      ? post.media.filter((item) => item?.url)
      : [];
    const firstPhoto = mediaItems.find((item) => item.type !== "video");
    const firstVideo = mediaItems.find((item) => item.type === "video");
    const image =
      firstPhoto?.url ||
      (firstVideo ? getVideoPosterUrl(firstVideo.url, 1200) : "") ||
      undefined;

    const authorName =
      post.author?.displayName ||
      post.author?.username ||
      "anyBlog author";

    const authorUrl = post.author?.username
      ? new URL(
          `/user/${encodeURIComponent(
            post.author.username
          )}`,
          SITE_URL
        ).toString()
      : undefined;

    const datePublished =
      post.publishedAt || post.createdAt;

    document.title = title;

    setMetaContent(
      "name",
      "description",
      description
    );

    setMetaContent("property", "og:type", "article");
    setMetaContent("property", "og:title", title);

    setMetaContent(
      "property",
      "og:description",
      description
    );

    setMetaContent("property", "og:url", shareUrl);

    setMetaContent("property", "og:image", image);

    setMetaContent(
      "name",
      "twitter:card",
      image ? "summary_large_image" : "summary"
    );

    setMetaContent("name", "twitter:title", title);

    setMetaContent(
      "name",
      "twitter:description",
      description
    );

    setMetaContent("name", "twitter:image", image);

    setCanonicalUrl(shareUrl);

    const structuredData = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",

      headline: post.title || "Untitled story",

      description,

      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": shareUrl,
      },

      author: {
        "@type": "Person",
        name: authorName,
        ...(authorUrl ? { url: authorUrl } : {}),
      },

      publisher: {
        "@type": "Organization",
        name: "anyBlog",
        url: SITE_URL,
      },

      ...(datePublished ? { datePublished } : {}),

      ...(post.updatedAt
        ? { dateModified: post.updatedAt }
        : {}),

      ...(image ? { image: [image] } : {}),
    };

    const jsonLd = document.createElement("script");

    jsonLd.id = "post-structured-data";

    jsonLd.type = "application/ld+json";

    jsonLd.textContent = JSON.stringify(
      structuredData
    ).replace(/</g, "\\u003c");

    document.head.appendChild(jsonLd);

    return () => {
      document.title = DEFAULT_TITLE;

      setMetaContent(
        "name",
        "description",
        DEFAULT_DESCRIPTION
      );

      setMetaContent(
        "property",
        "og:type",
        "website"
      );

      setMetaContent(
        "property",
        "og:title",
        DEFAULT_TITLE
      );

      setMetaContent(
        "property",
        "og:description",
        DEFAULT_DESCRIPTION
      );

      setMetaContent("property", "og:url", null);

      setMetaContent("property", "og:image", null);

      setMetaContent(
        "name",
        "twitter:card",
        "summary"
      );

      setMetaContent(
        "name",
        "twitter:title",
        DEFAULT_TITLE
      );

      setMetaContent(
        "name",
        "twitter:description",
        DEFAULT_DESCRIPTION
      );

      setMetaContent("name", "twitter:image", null);

      removeCanonicalUrl();

      jsonLd.remove();
    };
  }, [post, shareUrl]);

  /* ---------------------------------------------------------------- */
  /* Comment sorting                                                   */
  /* ---------------------------------------------------------------- */

  const sortedComments = useMemo(() => {
    const list = [...comments];

    if (commentSort === "newest") {
      return list.sort(
        (a, b) =>
          getCommentTime(b) - getCommentTime(a)
      );
    }

    if (commentSort === "replies") {
      return list.sort(
        (a, b) =>
          getReplyCount(b) - getReplyCount(a) ||
          getCommentTime(b) - getCommentTime(a)
      );
    }

    // Oldest first when explicitly selected.
    return list.sort(
      (a, b) =>
        getCommentTime(a) - getCommentTime(b)
    );
  }, [comments, commentSort]);

  /* ---------------------------------------------------------------- */
  /* Related stories                                                   */
  /* ---------------------------------------------------------------- */

  const hasRelatedResult =
    String(relatedResult.postId) ===
      String(post?.id ?? "") &&
    relatedResult.attempt === relatedRetry;

  const relatedLoading = Boolean(
    post?.id && !hasRelatedResult
  );

  const relatedError = hasRelatedResult
    ? relatedResult.error
    : "";

  const relatedPosts = useMemo(() => {
    if (!post) return [];

    const currentTags = new Set(
      getTags(post).map((tag) =>
        tag.toLocaleLowerCase()
      )
    );

    return (
      hasRelatedResult ? relatedResult.posts : []
    )
      .filter(
        (candidate) =>
          String(candidate.id) !== String(post.id) &&
          candidate.slug &&
          candidate.author?.username
      )
      .map((candidate) => {
        const sharedTags = new Set(
          getTags(candidate)
            .map((tag) => tag.toLocaleLowerCase())
            .filter((tag) => currentTags.has(tag))
        ).size;

        const candidateAuthor =
          candidate.author?.id ??
          candidate.author?.username;

        const currentAuthor =
          post.author?.id ??
          post.author?.username;

        return {
          post: candidate,
          sharedTags,
          sameAuthor: Boolean(
            candidateAuthor &&
              currentAuthor &&
              candidateAuthor === currentAuthor
          ),
        };
      })
      .sort(
        (a, b) =>
          b.sharedTags - a.sharedTags ||
          Number(b.sameAuthor) -
            Number(a.sameAuthor) ||
          getTimestamp(b.post.createdAt) -
            getTimestamp(a.post.createdAt)
      )
      .slice(0, 4)
      .map(({ post: candidate }) => candidate);
  }, [
    hasRelatedResult,
    post,
    relatedResult.posts,
  ]);

  /* ---------------------------------------------------------------- */
  /* Effects                                                           */
  /* ---------------------------------------------------------------- */

  /*
   * Fetch post using:
   * /:username/post/:slug
   */

  useEffect(() => {
    if (authLoading) return undefined;

    const loaded = loadedRef.current;

    const sameStory =
      Boolean(loaded) &&
      loaded.slug === slug &&
      loaded.username === urlUsername;

    if (sameStory && loaded.token === token) {
      return undefined;
    }

    let cancelled = false;

    const fetchPost = async () => {
      /*
       * Only reset the entire page when navigating
       * to a different story.
       */
      if (!sameStory) {
        loadedRef.current = null;

        setLoading(true);

        setLoadError("");

        setPost(null);

        setComments([]);

        setCommentsTotal(0);

        setTopLevelTotal(0);

        setCommentsHasMore(false);

        setCommentsNextCursor(null);

        setCommentsLoadingMore(false);

        setCommentsLoading(true);

        setNewCommentId(null);

        setReplyingTo(null);
      }

      try {
        if (!slug || !urlUsername) {
          throw new Error("Invalid post URL.");
        }

        const postResponse = await postApi.getPostByPath(
          urlUsername,
          slug,
          token
        );

        const fetchedPost =
          getResponseData(postResponse);

        if (!fetchedPost?.id) {
          throw new Error("Post not found.");
        }

        if (cancelled) return;

        loadedRef.current = {
          username: urlUsername,
          slug: fetchedPost.slug,
          token,
        };

        setPost(fetchedPost);

        /*
         * The post's own commentCount is the initial value for the
         * comment icon. The comments request then refines it with
         * the exact `totalAll` from the server.
         */
        const postCommentCount = Number(
          fetchedPost.commentCount
        );

        if (Number.isFinite(postCommentCount)) {
          setCommentsTotal((previous) =>
            sameStory
              ? Math.max(previous, postCommentCount)
              : postCommentCount
          );
        }

        /*
         * Same story + new token:
         * refresh post quietly without resetting comments.
         */
        if (sameStory) return;

        setSaved(isPostSaved(fetchedPost.id));

        const words = String(
          fetchedPost.content || ""
        )
          .trim()
          .split(/\s+/)
          .filter(Boolean).length;

        setReadTime(
          Math.max(1, Math.ceil(words / 200))
        );

        /*
         * Show the story immediately. Comments load independently
         * in a paginated request so they never block the page.
         */
        setLoading(false);
      } catch (error) {
        if (!cancelled && !sameStory) {
          console.error(
            "Failed to load post:",
            error
          );

          setLoadError(errorMessage(error));

          setPost(null);

          setComments([]);
          setCommentsTotal(0);
          setTopLevelTotal(0);
          setCommentsHasMore(false);
          setCommentsNextCursor(null);
          setCommentsLoadingMore(false);
          setCommentsLoading(false);
          setLoading(false);
        }
      }
    };

    fetchPost();

    return () => {
      cancelled = true;
    };
  }, [
    urlUsername,
    slug,
    token,
    authLoading,
  ]);

  /*
   * Paginated comments: load one page at a time so posts with
   * thousands of comments stay fast and never block the story.
   */
  useEffect(() => {
    if (!internalPostId || !postMatchesUrl) {
      return undefined;
    }

    let cancelled = false;
    const requestId = ++commentsRequestIdRef.current;

    setCommentsLoading(true);
    setCommentsLoadingMore(false);

    postApi
      .getComments(internalPostId, token, {
        sort: commentSort,
      })
      .then((commentsResponse) => {
        if (
          cancelled ||
          requestId !== commentsRequestIdRef.current
        ) {
          return;
        }

        const page = normalizeCommentPage(
          getResponseData(commentsResponse)
        );

        setComments(
          sortRepliesNewestFirst(page.comments)
        );
        setCommentsHasMore(page.hasMore);
        setCommentsNextCursor(page.nextCursor);

        // Top-level count: used for paging and the sort buttons only.
        if (page.total != null) {
          setTopLevelTotal(page.total);
        }

        // All comments (replies included): used for the comment icon.
        if (page.totalAll != null) {
          setCommentsTotal(page.totalAll);
        }

        setCommentsLoading(false);
      })
      .catch((commentsError) => {
        console.error(
          "Failed to load comments:",
          commentsError
        );

        if (
          cancelled ||
          requestId !== commentsRequestIdRef.current
        ) {
          return;
        }

        setComments([]);
        setCommentsHasMore(false);
        setCommentsNextCursor(null);
        setCommentsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    internalPostId,
    postMatchesUrl,
    commentSort,
    token,
  ]);

  /* ------------------------- Related stories ------------------------- */

  useEffect(() => {
    if (!post?.id) return undefined;

    let cancelled = false;

    const postId = String(post.id);

    postApi
      .getFeed(token, { limit: 20, sort: "new" })
      .then((response) => {
        if (cancelled) return;

        setRelatedResult({
          postId,
          attempt: relatedRetry,
          posts: extractPosts(response),
          error: "",
        });
      })
      .catch((error) => {
        console.error(
          "Failed to load related stories:",
          error
        );

        if (cancelled) return;

        setRelatedResult({
          postId,
          attempt: relatedRetry,
          posts: [],
          error: "Related stories couldn't be loaded.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [
    post?.id,
    relatedRetry,
    token,
  ]);

  /* ------------------------- Canonical URL ------------------------- */

  useEffect(() => {
    if (!post?.slug || !post?.author?.username) {
      return;
    }

    const correctPath = getPostUrl(post);

    if (
      correctPath &&
      location.pathname !== correctPath
    ) {
      navigate(
        `${correctPath}${location.search}${location.hash}`,
        { replace: true, state: location.state }
      );
    }
  }, [
    post,
    location.pathname,
    location.search,
    location.hash,
    location.state,
    navigate,
  ]);

  /* ------------------------- Scroll to comments ------------------------- */

  useEffect(() => {
    if (
      !post?.id ||
      location.hash !== "#comments"
    ) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      document
        .getElementById("comments")
        ?.scrollIntoView({ block: "start" });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [post?.id, location.hash]);

  /* ------------------------- Reading progress ------------------------- */

  useEffect(() => {
    let frame = 0;

    const handleScroll = () => {
      if (frame) return;

      frame = window.requestAnimationFrame(() => {
        frame = 0;

        const doc = document.documentElement;

        const total =
          doc.scrollHeight - doc.clientHeight;

        const progress =
          total > 0
            ? Math.min(
                100,
                Math.max(
                  0,
                  (window.scrollY / total) * 100
                )
              )
            : 0;

        const roundedProgress =
          Math.round(progress);

        setScrollProgress((current) =>
          current === roundedProgress
            ? current
            : roundedProgress
        );
      });
    };

    handleScroll();

    window.addEventListener(
      "scroll",
      handleScroll,
      { passive: true }
    );

    window.addEventListener(
      "resize",
      handleScroll
    );

    return () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
      }

      window.removeEventListener(
        "scroll",
        handleScroll
      );

      window.removeEventListener(
        "resize",
        handleScroll
      );
    };
  }, [post?.id]);

  /* ------------------------- Focus new comment ------------------------- */

  useEffect(() => {
    if (
      newCommentId &&
      newCommentRef.current
    ) {
      newCommentRef.current.scrollIntoView({
        behavior: "auto",
        block: "center",
      });
    }
  }, [newCommentId]);

  useEffect(() => {
    if (!newCommentId) return undefined;

    const timer = window.setTimeout(
      () => setNewCommentId(null),
      3000
    );

    return () => window.clearTimeout(timer);
  }, [newCommentId]);

  /* ------------------------- Reader settings ------------------------- */

  useEffect(() => {
    if (!showSettings) return undefined;

    const onPointerDown = (event) => {
      if (
        settingsRef.current &&
        !settingsRef.current.contains(event.target)
      ) {
        setShowSettings(false);
      }
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setShowSettings(false);
      }
    };

    document.addEventListener(
      "mousedown",
      onPointerDown
    );

    document.addEventListener(
      "keydown",
      onKeyDown
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        onPointerDown
      );

      document.removeEventListener(
        "keydown",
        onKeyDown
      );
    };
  }, [showSettings]);

  useEffect(
    () => () =>
      window.clearTimeout(copiedTimerRef.current),
    []
  );

  /* ---------------------------------------------------------------- */
  /* Handlers                                                          */
  /* ---------------------------------------------------------------- */

  const needAuth = useCallback(() => {
    const from = `${canonicalPath}${location.hash || ""}`;

    navigate("/signin", {
      state: { from },
    });
  }, [
    navigate,
    canonicalPath,
    location.hash,
  ]);

  /* ------------------------- Reactions ------------------------- */

  const handleReactionChange = useCallback(
    (liked, likeCount) => {
      setPost((current) =>
        current
          ? {
              ...current,
              likedByMe: liked,
              likeCount,
            }
          : current
      );
    },
    []
  );

  const handleCommentReactionChange = useCallback(
    (commentId, liked, likeCount) => {
      setComments((previous) =>
        updateCommentInTree(previous, commentId, {
          likedByMe: liked,
          likeCount,
        })
      );
    },
    []
  );

  /* ------------------------- Votes ------------------------- */

  const handleVoteChange = useCallback(
    (myVote, voteCount) => {
      setPost((current) =>
        current
          ? {
              ...current,
              myVote,
              voteCount,
            }
          : current
      );
    },
    []
  );

  /* ------------------------- Bookmarks ------------------------- */

  const toggleSaved = () => {
    if (!internalPostId) return;

    const key = String(internalPostId);

    try {
      const stored = JSON.parse(
        readStored(SAVED_POSTS_KEY, "[]")
      );

      const current = Array.isArray(stored)
        ? stored.map(String)
        : [];

      const next = current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key];

      writeStored(
        SAVED_POSTS_KEY,
        JSON.stringify(next)
      );

      setSaved(next.includes(key));
    } catch {
      // Ignore malformed or unavailable local storage.
    }
  };

  /* ------------------------- Scroll to comments ------------------------- */

  const scrollToComments = () =>
    document
      .getElementById("comments")
      ?.scrollIntoView({
        behavior: "auto",
        block: "start",
      });

  /* ------------------------- Copy URL ------------------------- */

  const copyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(
          shareUrl
        );
      } else {
        const textarea =
          document.createElement("textarea");

        textarea.value = shareUrl;

        textarea.style.position = "fixed";
        textarea.style.opacity = "0";

        document.body.appendChild(textarea);

        textarea.select();

        document.execCommand("copy");

        document.body.removeChild(textarea);
      }

      setCopied(true);

      window.clearTimeout(
        copiedTimerRef.current
      );

      copiedTimerRef.current =
        window.setTimeout(
          () => setCopied(false),
          2000
        );
    } catch {
      // Clipboard access may be blocked.
    }
  };

  /* ---------------------------------------------------------------- */
  /* Create top-level comment                                          */
  /* ---------------------------------------------------------------- */

  const handleAddComment = async (event) => {
    event?.preventDefault();

    const text = newComment.trim();

    if (
      !text ||
      !token ||
      !account ||
      !internalPostId ||
      commentsLoading ||
      submittingRef.current
    ) {
      return;
    }

    submittingRef.current = true;

    const tempId = `temp-${Date.now()}`;

    const optimistic = {
      id: tempId,
      parentId: null,
      content: text,
      createdAt: new Date().toISOString(),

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

      _optimistic: true,
    };

    /*
     * Add the optimistic comment.
     *
     * sortedComments uses createdAt descending by default,
     * so the new comment appears at the top immediately.
     */
    setComments((previous) => [
      ...previous,
      optimistic,
    ]);

    setNewComment("");

    setSubmitting(true);

    try {
      const response = await postApi.addComment(
        internalPostId,
        text,
        null,
        token
      );

      const savedComment = normalizeCommentNode(
        attachCommentAuthor(
          getResponseData(response),
          account
        )
      );

      /*
       * Replace temporary comment with server comment.
       */
      setComments((previous) =>
        previous.map((comment) =>
          comment.id === tempId
            ? savedComment
            : comment
        )
      );

      setCommentsTotal((previous) => previous + 1);
      setTopLevelTotal((previous) => previous + 1);

      setCommentComposerRevision((previous) => previous + 1);

      setNewCommentId(savedComment.id);
    } catch (error) {
      /*
       * Remove failed optimistic comment.
       */
      setComments((previous) =>
        previous.filter(
          (comment) => comment.id !== tempId
        )
      );

      setNewComment(text);

      window.alert(errorMessage(error));
    } finally {
      submittingRef.current = false;

      setSubmitting(false);
    }
  };

  /* ---------------------------------------------------------------- */
  /* Create reply                                                      */
  /* ---------------------------------------------------------------- */

  const submitReply = async (
    content,
    parentId,
    onSuccess
  ) => {
    if (
      !token ||
      !internalPostId ||
      submittingRef.current
    ) {
      return;
    }

    submittingRef.current = true;

    setSubmitting(true);

    try {
      const response = await postApi.addComment(
        internalPostId,
        content,
        parentId,
        token
      );

      const savedReply = normalizeCommentNode(
        attachCommentAuthor(
          getResponseData(response),
          account
        )
      );

      /*
       * Recursively find the parent comment.
       *
       * IMPORTANT:
       * Prepend the reply instead of appending it.
       * This makes the newest reply appear first.
       */
      const addReplyToTree = (nodes) =>
        nodes.map((node) => {
          if (
            String(node.id) === String(parentId)
          ) {
            return {
              ...node,
              replyCount: getReplyCount(node) + 1,
              replies: [
                savedReply,
                ...(node.replies || []),
              ],
            };
          }

          if (node.replies?.length) {
            return {
              ...node,
              replies: addReplyToTree(
                node.replies
              ),
            };
          }

          return node;
        });

      setComments((previous) =>
        addReplyToTree(previous)
      );

      // A reply counts toward the post total, not the top-level total.
      setCommentsTotal((previous) => previous + 1);

      onSuccess?.();
    } catch (error) {
      window.alert(errorMessage(error));
    } finally {
      submittingRef.current = false;

      setSubmitting(false);
    }
  };

  /* ---------------------------------------------------------------- */
  /* Edit comment                                                      */
  /* ---------------------------------------------------------------- */

  const handleEditComment = async (comment, content) => {
    const text = String(content ?? "").trim();

    if (!comment?.id || !text) return;

    if (!token || !internalPostId) {
      throw new Error(
        "You need to sign in to edit this comment."
      );
    }

    const response = await postApi.updateComment(
      internalPostId,
      comment.id,
      text,
      token
    );

    const updated = getResponseData(response) || {};
    const nextContent =
      typeof updated.content === "string"
        ? updated.content
        : text;
    const nextUpdatedAt =
      updated.updatedAt || new Date().toISOString();

    setComments((previous) =>
      updateCommentInTree(previous, comment.id, {
        content: nextContent,
        updatedAt: nextUpdatedAt,
      })
    );

    return {
      ...updated,
      content: nextContent,
      updatedAt: nextUpdatedAt,
    };
  };

  /* Delete comment   ----------------  */

  const handleDeleteComment = async (comment) => {
    if (
      !token ||
      !internalPostId ||
      deletingCommentId
    ) {
      return;
    }

    if (
      !window.confirm(
        "Delete this comment and any replies to it?"
      )
    ) {
      return;
    }

    setDeletingCommentId(comment.id);

    try {
      const response = await postApi.deleteComment(
        internalPostId,
        comment.id,
        token
      );

      const deletedData = getResponseData(response);
      const deletedCount = Math.max(
        1,
        Number(deletedData?.deletedCount) || 1
      );

      setComments((previous) =>
        removeCommentFromTree(
          previous,
          comment.id
        )
      );

      setCommentsTotal((previous) =>
        Math.max(0, previous - deletedCount)
      );

      // Deleting a top-level comment lowers the top-level total too.
      if (!comment.parentId) {
        setTopLevelTotal((previous) =>
          Math.max(0, previous - 1)
        );
      }

      setReplyingTo(null);
    } catch (error) {
      window.alert(errorMessage(error));
    } finally {
      setDeletingCommentId(null);
    }
  };

  /* ---------------------------------------------------------------- */
  /* Paginated comment loading                                         */
  /* ---------------------------------------------------------------- */

  const loadMoreComments = async () => {
    if (
      !internalPostId ||
      commentsLoadingMore ||
      !commentsHasMore ||
      !commentsNextCursor
    ) {
      return;
    }

    const requestId = commentsRequestIdRef.current;

    setCommentsLoadingMore(true);

    try {
      const response = await postApi.getComments(
        internalPostId,
        token,
        {
          sort: commentSort,
          cursor: commentsNextCursor,
        }
      );

      if (requestId !== commentsRequestIdRef.current) {
        return;
      }

      const page = normalizeCommentPage(
        getResponseData(response)
      );

      setComments((previous) => {
        const existing = new Set(
          previous.map((comment) => String(comment.id))
        );
        const incoming = page.comments.filter(
          (comment) =>
            !existing.has(String(comment.id))
        );

        return [...previous, ...incoming];
      });

      setCommentsHasMore(page.hasMore);
      setCommentsNextCursor(page.nextCursor);

      if (page.total != null) {
        setTopLevelTotal(page.total);
      }

      if (page.totalAll != null) {
        setCommentsTotal(page.totalAll);
      }
    } catch (error) {
      window.alert(errorMessage(error));
    } finally {
      setCommentsLoadingMore(false);
    }
  };

  const loadReplies = async (parentComment) => {
    if (!internalPostId || !parentComment?.id) return;

    const requestId = commentsRequestIdRef.current;

    const response = await postApi.getComments(
      internalPostId,
      token,
      {
        parentId: parentComment.id,
        cursor: parentComment.repliesNextCursor || undefined,
      }
    );

    if (requestId !== commentsRequestIdRef.current) {
      return;
    }

    const page = normalizeCommentPage(
      getResponseData(response)
    );

    setComments((previous) =>
      attachRepliesToTree(
        previous,
        parentComment.id,
        page
      )
    );
  };

  /* ---------------------------------------------------------------- */
  /* Render                                                            */
  /* ---------------------------------------------------------------- */

  const showSkeleton =
    authLoading ||
    loading ||
    (Boolean(post) && !postMatchesUrl);

  if (showSkeleton) {
    return (
      <>
        <Header />

        <main className="smart-loader-story-container">
          <SmartLoader
            variant="story"
            label="Loading story…"
          />
        </main>
      </>
    );
  }

  if (!post) {
    return (
      <>
        <Header />

        <div className="center">
          <div className="card center-text">
            <h2>Post not found</h2>

            <p className="muted">
              {loadError ||
                "This story may have been removed or is temporarily unavailable."}
            </p>

            <Link
              to="/"
              className="btn btn-primary"
              onClick={backToFeed}
            >
              Go back to feed
            </Link>
          </div>
        </div>
      </>
    );
  }

  /* ------------------------- Post data ------------------------- */

  const authorLabel =
    post.author?.displayName ||
    post.author?.username ||
    "Anonymous";
  const authorProfileUrl = buildProfilePath(post.author?.username);
  const accountProfileUrl = buildProfilePath(account?.username);

  const postImages = Array.isArray(post.media)
    ? post.media.filter((image) => image?.url)
    : [];
  const postTags = getTags(post);
  const postTaggedUsers = Array.isArray(post.taggedUsers)
    ? post.taggedUsers.filter((person) => person?.username)
    : [];

  const followers =
    post.author?.stats?.followersCount ??
    post.author?.followersCount;

  const returnToPost =
    `${canonicalPath}${location.hash || ""}`;

  /* ---------------------------------------------------------------- */
  /* Page JSX                                                          */
  /* ---------------------------------------------------------------- */

  return (
    <>
      {/* Reading progress */}
      <div
        className="reading-progress-container"
        aria-hidden="true"
      >
        <div
          className="reading-progress-bar"
          style={{
            width: `${scrollProgress}%`,
          }}
        />
      </div>

      <Header />

      <main className="container reader reader-page">

        {/* ========================================================== */}
        {/* LEFT: ACTION RAIL                                           */}
        {/* ========================================================== */}

        <div
          className="post-rail"
          role="toolbar"
          aria-label="Post actions"
        >
          <VoteRail
            key={`${post.id}:${token ?? "anon"}:vote`}
            post={post}
            account={account}
            token={token}
            onNeedAuth={needAuth}
            onChange={handleVoteChange}
          />

          <ReactButton
            key={`${post.id}:${token ?? "anon"}:reaction`}
            post={post}
            account={account}
            token={token}
            onNeedAuth={needAuth}
            onChange={handleReactionChange}
          />

          <button
            type="button"
            className="rail-btn"
            onClick={scrollToComments}
            aria-label={`${totalComments} comments`}
            title="Jump to comments"
          >
            <MessageCircleMore />
            <span>{totalComments}</span>
          </button>

          <button
            type="button"
            className={`rail-btn ${
              saved ? "active" : ""
            }`}
            onClick={toggleSaved}
            aria-pressed={saved}
            aria-label={
              saved
                ? "Remove from reading list"
                : "Add to reading list"
            }
            title="Reading list"
          >
            {saved ? (
              <BookmarkCheck />
            ) : (
              <Bookmark />
            )}

            <span>
              {saved ? "Saved" : "Save"}
            </span>
          </button>

          <button
            type="button"
            className={`rail-btn ${
              copied ? "active" : ""
            }`}
            onClick={copyLink}
            aria-label="Copy link"
            title="Copy link"
          >
            {copied ? <Check /> : <Link2 />}

            <span aria-live="polite">
              {copied ? "Copied" : "Copy"}
            </span>
          </button>

          <a
            className="rail-btn"
            href={tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Share on X"
            title="Share on X"
          >
            <Share2 />
            <span>Share</span>
          </a>
        </div>

        {/* ========================================================== */}
        {/* CENTER: ARTICLE AND DISCUSSION                              */}
        {/* ========================================================== */}

        <div className="post-column">

          <Link
            to="/"
            className="back-link"
            onClick={backToFeed}
          >
            <ArrowLeft />
            Back to feed
          </Link>

          {/* ------------------------- Article ------------------------- */}

          <article className="post-card">

            {postImages.length > 0 && (
              <MediaGallery
                media={postImages}
                title={post.title || "Post"}
                label="Post media"
                variant="reader"
                priorityFirst
              />
            )}

            <div className="post-body">

              <div className="post-header-meta">

                {authorProfileUrl ? (
                  <Link
                    to={authorProfileUrl}
                    className="post-header-avatar-link"
                    aria-label={`Visit ${authorLabel}'s profile`}
                  >
                    <img
                      src={avatarUrl(post.author)}
                      alt={
                        post.author?.username || "author"
                      }
                      className="post-header-avatar"
                    />
                  </Link>
                ) : (
                  <img
                    src={avatarUrl(post.author)}
                    alt={
                      post.author?.username || "author"
                    }
                    className="post-header-avatar"
                  />
                )}

                <div className="post-meta-text">

                  <div className="post-author-line">

                    {authorProfileUrl ? (
                      <Link
                        to={authorProfileUrl}
                        className="author post-author-link"
                      >
                        {authorLabel}
                      </Link>
                    ) : (
                      <span className="author">
                        {authorLabel}
                      </span>
                    )}

                    {post.author?.username && (
                      <span className="post-header-follow">
                        <FollowButton
                          userId={post.author.id}
                          username={post.author.username}
                          account={account}
                          token={token}
                          onNeedAuth={needAuth}
                          initialIsFollowing={
                            post.author?.relationship
                              ?.isFollowing ??
                            post.author?.isFollowing
                          }
                          initialFollowersCount={followers}
                        />
                      </span>
                    )}

                  </div>

                  <div className="post-meta-sub">
                    <span>
                      {formatDate(post.createdAt)}
                    </span>

                    <span className="post-meta-sep">
                      •
                    </span>

                    <span>
                      {readTime} min read
                    </span>
                  </div>

                </div>
              </div>

              <h1 className="post-hero-title">
                {post.title}
              </h1>

              <div className="prose">
                <MarkdownContent
                  content={post.content}
                />
              </div>

              {postTags.length > 0 && (
                <div
                  className="post-detail-tags"
                  aria-label="Post tags"
                >
                  {postTags.map((tag) => (
                    <Link
                      key={tag}
                      to={`/search?tag=${encodeURIComponent(tag)}`}
                      className="post-detail-tag"
                    >
                      #{tag}
                    </Link>
                  ))}
                </div>
              )}

              {postTaggedUsers.length > 0 && (
                <div
                  className="post-detail-people"
                  aria-label="Tagged people"
                >
                  <span className="post-detail-people-label">With</span>
                  {postTaggedUsers.map((person) => {
                    const label =
                      person.displayName || person.username;
                    const url = buildProfilePath(person.username);

                    return url ? (
                      <Link
                        key={person.id || person.username}
                        to={url}
                        className="post-detail-person"
                      >
                        <img
                          src={getAvatarUrl(person)}
                          alt=""
                          className="post-detail-person-avatar"
                          loading="lazy"
                        />
                        {label}
                      </Link>
                    ) : (
                      <span
                        key={person.id || person.username}
                        className="post-detail-person"
                      >
                        <img
                          src={getAvatarUrl(person)}
                          alt=""
                          className="post-detail-person-avatar"
                          loading="lazy"
                        />
                        {label}
                      </span>
                    );
                  })}
                </div>
              )}

            </div>
          </article>

          {/* ========================================================== */}
          {/* DISCUSSION                                                 */}
          {/* ========================================================== */}

          <section
            className="discussion"
            id="comments"
          >

            {/* Discussion heading and sort */}

            <div className="discussion-head">

              <h3>Discussion</h3>

              <span className="discussion-count">
                {totalComments}
              </span>

              {(topLevelTotal > 1 || commentsHasMore) && (
                <div
                  className="comment-sort"
                  role="group"
                  aria-label="Sort comments"
                >
                  {COMMENT_SORTS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={
                        commentSort === item.value
                          ? "active"
                          : ""
                      }
                      onClick={() =>
                        setCommentSort(item.value)
                      }
                      aria-pressed={
                        commentSort === item.value
                      }
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

            </div>

            {/* ------------------------- Comment composer ------------------------- */}

            {account ? (
              <form
                onSubmit={handleAddComment}
                className="comment-composer"
              >

                {accountProfileUrl ? (
                  <Link
                    to={accountProfileUrl}
                    className="composer-avatar-link"
                    aria-label="Visit your profile"
                  >
                    <img
                      src={avatarUrl(account)}
                      alt=""
                      className="composer-avatar"
                    />
                  </Link>
                ) : (
                  <img
                    src={avatarUrl(account)}
                    alt=""
                    className="composer-avatar"
                  />
                )}

                <div className="composer-main">

                  <MarkdownCommentEditor
                    key={commentComposerRevision}
                    value={newComment}
                    onChange={(event) =>
                      setNewComment(event.target.value)
                    }
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        (event.metaKey || event.ctrlKey)
                      ) {
                        handleAddComment(event);
                      }
                    }}
                    placeholder="Add to the discussion — Markdown supported"
                    rows={3}
                    ariaLabel="Write a comment"
                  />

                  <div className="composer-foot">

                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={
                        commentsLoading ||
                        submitting ||
                        !newComment.trim()
                      }
                    >
                      {submitting
                        ? "Posting…"
                        : "Comment"}
                    </button>

                    <span className="composer-hint">
                      Markdown supported · Ctrl + Enter to send
                    </span>

                  </div>
                </div>

              </form>
            ) : (
              <div className="signin-prompt">
                <p>
                  <Link
                    to="/signin"
                    state={{ from: returnToPost }}
                  >
                    Sign in
                  </Link>{" "}
                  to join the discussion, or{" "}
                  <Link
                    to="/signup"
                    state={{ from: returnToPost }}
                  >
                    create an account
                  </Link>
                  .
                </p>
              </div>
            )}

            {/* ------------------------- Comments list ------------------------- */}

            {commentsLoading ? (
              <PageLoader
                label="Loading comments…"
              />
            ) : comments.length === 0 ? (
              <p className="muted">
                No comments yet. Start the conversation!
              </p>
            ) : (
              <div className="comment-list">

                {sortedComments.map((comment) => (
                  <CommentItem
                    key={comment.id}
                    postId={internalPostId}
                    comment={comment}
                    postAuthorUsername={
                      post.author?.username
                    }
                    replyingTo={replyingTo}
                    setReplyingTo={setReplyingTo}
                    submitReply={submitReply}
                    account={account}
                    token={token}
                    onNeedAuth={needAuth}
                    onCommentReactionChange={
                      handleCommentReactionChange
                    }
                    deletingCommentId={
                      deletingCommentId
                    }
                    onDeleteComment={
                      handleDeleteComment
                    }
                    onEditComment={handleEditComment}
                    onLoadReplies={loadReplies}
                    isSubmitting={submitting}
                    isNew={
                      comment.id === newCommentId
                    }
                    registerRef={newCommentRef}
                  />
                ))}

                {commentsHasMore && (
                  <button
                    type="button"
                    className="load-more-comments"
                    onClick={loadMoreComments}
                    disabled={commentsLoadingMore}
                  >
                    {commentsLoadingMore
                      ? "Loading more comments…"
                      : "Load more comments"}
                  </button>
                )}

              </div>
            )}

          </section>

        </div>

        {/* ========================================================== */}
        {/* RIGHT: AUTHOR DETAILS AND RELATED STORIES                    */}
        {/* ========================================================== */}

        <aside
          className="post-aside"
          aria-label="Author and related stories"
        >

          {/* ------------------------- Author card ------------------------- */}

          <div className="author-card">

            <div className="author-card-body">

              <div className="author-card-top">

                {authorProfileUrl ? (
                  <Link
                    to={authorProfileUrl}
                    className="author-card-avatar-link"
                    aria-label={`Visit ${authorLabel}'s profile`}
                  >
                    <img
                      src={avatarUrl(post.author)}
                      alt=""
                      className="author-card-avatar"
                    />
                  </Link>
                ) : (
                  <img
                    src={avatarUrl(post.author)}
                    alt=""
                    className="author-card-avatar"
                  />
                )}

                <h2 className="author-card-name">
                  {authorProfileUrl ? (
                    <Link
                      to={authorProfileUrl}
                      className="author-card-name-link"
                    >
                      {authorLabel}
                    </Link>
                  ) : (
                    authorLabel
                  )}
                </h2>

                {post.author?.username && (
                  <span className="author-card-follow">
                    <FollowButton
                      userId={post.author.id}
                      username={post.author.username}
                      account={account}
                      token={token}
                      onNeedAuth={needAuth}
                      initialIsFollowing={
                        post.author?.relationship
                          ?.isFollowing ??
                        post.author?.isFollowing
                      }
                      initialFollowersCount={followers}
                    />
                  </span>
                )}

              </div>

              {post.author?.bio && (
                <p className="author-card-bio">
                  {post.author.bio}
                </p>
              )}

              {followers != null && (
                <p className="author-card-stats">
                  <strong>{followers}</strong>{" "}

                  {Number(followers) === 1
                    ? "follower"
                    : "followers"}
                </p>
              )}

              {authorProfileUrl && (
                <Link
                  to={authorProfileUrl}
                  className="btn btn-ghost btn-sm"
                >
                  View profile
                </Link>
              )}

            </div>
          </div>

          {/* ------------------------- Related stories ------------------------- */}

          <section
            className="related-stories-card"
            aria-labelledby="related-stories-title"
          >

            <h3 id="related-stories-title">
              Related stories
            </h3>

            {relatedLoading ? (
              <SmartLoader
                variant="related"
                label="Finding related stories…"
              />
            ) : relatedError ? (
              <>
                <p
                  className="related-stories-state"
                  role="alert"
                >
                  {relatedError}
                </p>

                <button
                  type="button"
                  className="related-stories-retry"
                  onClick={() =>
                    setRelatedRetry(
                      (value) => value + 1
                    )
                  }
                >
                  Try again
                </button>
              </>
            ) : relatedPosts.length > 0 ? (
              <ol className="related-story-list">

                {relatedPosts.map((relatedPost) => {
                  const relatedAuthorUrl = buildProfilePath(
                    relatedPost.author?.username
                  );

                  return (
                    <li key={relatedPost.id}>

                      <Link
                        to={
                          getPostUrl(relatedPost) ?? "/"
                        }
                      >
                        {relatedPost.title ||
                          "Untitled story"}
                      </Link>

                      {relatedAuthorUrl ? (
                        <Link
                          to={relatedAuthorUrl}
                          className="related-story-author"
                        >
                          {relatedPost.author.displayName ||
                            relatedPost.author.username}
                        </Link>
                      ) : (
                        <span>
                          {relatedPost.author?.displayName ||
                            relatedPost.author?.username}
                        </span>
                      )}

                    </li>
                  );
                })}

              </ol>
            ) : (
              <p className="related-stories-state">
                No other stories to recommend yet.
              </p>
            )}

          </section>

        </aside>

        {/* ========================================================== */}
        {/* FLOATING READER SETTINGS                                   */}
        {/* ========================================================== */}

        <div
          className="reader-settings-floating"
          ref={settingsRef}
        >

          {showSettings && (
            <div
              className="reader-settings-panel"
              role="group"
              aria-label="Reading settings"
            >

              {/* Theme */}

              <div className="settings-group">

                <span className="settings-label">
                  Theme
                </span>

                <div className="settings-options">

                  <button
                    type="button"
                    className={`reader-opt ${
                      theme === "dark" ? "active" : ""
                    }`}
                    onClick={() =>
                      updateSettings({
                        theme: "dark",
                      })
                    }
                    title="Dark mode"
                    aria-pressed={theme === "dark"}
                  >
                    🌙
                  </button>

                  <button
                    type="button"
                    className={`reader-opt ${
                      theme === "light" ? "active" : ""
                    }`}
                    onClick={() =>
                      updateSettings({
                        theme: "light",
                      })
                    }
                    title="Light mode"
                    aria-pressed={theme === "light"}
                  >
                    ☀️
                  </button>

                </div>
              </div>

              {/* Font size */}

              <div className="settings-group">

                <span className="settings-label">
                  Font size
                </span>

                <div className="settings-options">

                  {[
                    ["17px", "A-", "Small text"],
                    ["19px", "A", "Normal text"],
                    ["22px", "A+", "Large text"],
                  ].map(([value, label, title]) => (
                    <button
                      key={value}
                      type="button"
                      className={`reader-opt ${
                        fontSize === value
                          ? "active"
                          : ""
                      }`}
                      onClick={() =>
                        updateSettings({
                          readerFontSize: value,
                        })
                      }
                      title={title}
                      aria-pressed={
                        fontSize === value
                      }
                    >
                      {label}
                    </button>
                  ))}

                </div>
              </div>

              {/* Font style */}

              <div className="settings-group">

                <span className="settings-label">
                  Font style
                </span>

                <div className="settings-options">

                  <button
                    type="button"
                    className={`reader-opt ${
                      fontFamily ===
                      "var(--font-serif)"
                        ? "active"
                        : ""
                    }`}
                    onClick={() =>
                      updateSettings({
                        readerFontFamily: "serif",
                      })
                    }
                    style={{
                      fontFamily: "var(--font-serif)",
                    }}
                    aria-pressed={
                      fontFamily ===
                      "var(--font-serif)"
                    }
                  >
                    Serif
                  </button>

                  <button
                    type="button"
                    className={`reader-opt ${
                      fontFamily ===
                      "var(--font-sans)"
                        ? "active"
                        : ""
                    }`}
                    onClick={() =>
                      updateSettings({
                        readerFontFamily: "sans",
                      })
                    }
                    style={{
                      fontFamily: "var(--font-sans)",
                    }}
                    aria-pressed={
                      fontFamily ===
                      "var(--font-sans)"
                    }
                  >
                    Sans
                  </button>

                </div>
              </div>

            </div>
          )}

          {/* Settings toggle */}

          <button
            type="button"
            className="settings-toggle-btn"
            onClick={() =>
              setShowSettings(
                (current) => !current
              )
            }
            title={
              showSettings
                ? "Close reading settings"
                : "Reading settings"
            }
            aria-label={
              showSettings
                ? "Close reading settings"
                : "Open reading settings"
            }
            aria-expanded={showSettings}
          >
            {showSettings ? "✕" : "Aa"}
          </button>

        </div>

      </main>
    </>
  );
}