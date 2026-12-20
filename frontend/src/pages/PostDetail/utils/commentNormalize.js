import { countAll } from "./commentTree.js";

export const getResponseData = (response) => response?.data ?? response;

export const attachCommentAuthor = (comment, account) => ({
  ...comment,
  author: comment.author || {
    id: comment.authorId ?? account?.id,
    username: account?.username,
    displayName: account?.displayName,
    avatarUrl: account?.avatarUrl,
  },
});

export const normalizeCommentNode = (node) => {
  const replies = Array.isArray(node?.replies) ? node.replies.map(normalizeCommentNode) : [];
  const count = Number(node?.replyCount);
  const likeCount = Number(node?.likeCount);
  return {
    ...node,
    replies,
    replyCount:
      node?.replyCount !== undefined && Number.isFinite(count)
        ? Math.max(0, Math.trunc(count))
        : countAll(replies),
    likeCount: Number.isFinite(likeCount) ? Math.max(0, Math.trunc(likeCount)) : 0,
    likedByMe: Boolean(node?.likedByMe),
    repliesHasMore: Boolean(node?.repliesHasMore),
    repliesNextCursor: node?.repliesNextCursor || null,
  };
};

const toTotal = (value) => {
  if (value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : null;
};

export const normalizeCommentPage = (data) => {
  if (Array.isArray(data)) {
    return {
      comments: data.map(normalizeCommentNode),
      total: null, totalAll: null, hasMore: false, nextCursor: null,
    };
  }
  const list = Array.isArray(data?.comments) ? data.comments : [];
  return {
    comments: list.map(normalizeCommentNode),
    total: toTotal(data?.total),
    totalAll: toTotal(data?.totalAll),
    hasMore: Boolean(data?.hasMore),
    nextCursor: data?.nextCursor || null,
  };
};