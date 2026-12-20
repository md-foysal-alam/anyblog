export const countAll = (nodes = []) =>
  nodes.reduce((sum, node) => sum + 1 + countAll(node.replies || []), 0);

export const getReplyCount = (comment) => {
  const count = Number(comment?.replyCount);
  return comment?.replyCount !== undefined && Number.isFinite(count)
    ? Math.max(0, Math.trunc(count))
    : countAll(comment?.replies || []);
};

export const getCommentTime = (comment) => {
  const timestamp = new Date(comment?.createdAt || 0).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

export const isCommentEdited = (comment) => {
  const created = new Date(comment?.createdAt || 0).getTime();
  const updated = new Date(comment?.updatedAt || comment?.createdAt || 0).getTime();
  return Number.isFinite(created) && Number.isFinite(updated) && updated > created;
};

export const removeCommentFromTree = (nodes, commentId) => {
  const walk = (list) => {
    let directRemoved = false;
    let anyRemoved = false;
    const next = [];
    for (const node of list) {
      if (String(node.id) === String(commentId)) { directRemoved = true; anyRemoved = true; continue; }
      const child = walk(node.replies || []);
      if (!child.anyRemoved) { next.push(node); continue; }
      anyRemoved = true;
      const replies = child.nodes;
      const currentCount = getReplyCount(node);
      const replyCount = child.directRemoved ? Math.max(0, currentCount - 1) : currentCount;
      next.push({ ...node, replies, replyCount,
        repliesHasMore: replyCount > replies.length ? node.repliesHasMore !== false : false });
    }
    return { nodes: next, directRemoved, anyRemoved };
  };
  return walk(nodes).nodes;
};

export const updateCommentInTree = (nodes, commentId, updates) =>
  nodes.map((node) => {
    if (String(node.id) === String(commentId)) return { ...node, ...updates };
    if (node.replies?.length) {
      return { ...node, replies: updateCommentInTree(node.replies, commentId, updates) };
    }
    return node;
  });

export const sortRepliesNewestFirst = (nodes = []) =>
  nodes.map((node) => ({
    ...node,
    replies: sortRepliesNewestFirst(
      [...(node.replies || [])].sort((a, b) => getCommentTime(b) - getCommentTime(a))
    ),
  }));

export const attachRepliesToTree = (nodes, parentId, page) =>
  nodes.map((node) => {
    if (String(node.id) === String(parentId)) {
      const existing = node.replies || [];
      const existingIds = new Set(existing.map((r) => String(r.id)));
      const incoming = page.comments.filter((r) => !existingIds.has(String(r.id)));
      return { ...node, replies: [...existing, ...incoming],
        repliesHasMore: page.hasMore, repliesNextCursor: page.nextCursor || null };
    }
    if (node.replies?.length) {
      return { ...node, replies: attachRepliesToTree(node.replies, parentId, page) };
    }
    return node;
  });