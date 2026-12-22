import { useEffect, useMemo, useRef, useState } from "react";
import { postApi } from "../../../api/posts.js";
import { logger } from "../../../utils/logger.js";
import { countAll, sortRepliesNewestFirst, attachRepliesToTree } from "../utils/commentTree.js";
import { getResponseData, normalizeCommentPage } from "../utils/commentNormalize.js";

export default function useComments({ internalPostId, postMatchesUrl, commentSort, token }) {
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsLoadingMore, setCommentsLoadingMore] = useState(false);
  const [commentsHasMore, setCommentsHasMore] = useState(false);
  const [commentsNextCursor, setCommentsNextCursor] = useState(null);
  const [commentsTotal, setCommentsTotal] = useState(0);
  const [topLevelTotal, setTopLevelTotal] = useState(0);
  const commentsRequestIdRef = useRef(0);

  useEffect(() => {
    if (!internalPostId || !postMatchesUrl) return undefined;
    let cancelled = false;
    const requestId = ++commentsRequestIdRef.current;

    setCommentsLoading(true);
    setCommentsLoadingMore(false);

    postApi.getComments(internalPostId, token, { sort: commentSort })
      .then((res) => {
        if (cancelled || requestId !== commentsRequestIdRef.current) return;
        const page = normalizeCommentPage(getResponseData(res));
        setComments(sortRepliesNewestFirst(page.comments));
        setCommentsHasMore(page.hasMore);
        setCommentsNextCursor(page.nextCursor);
        if (page.total != null) setTopLevelTotal(page.total);
        if (page.totalAll != null) setCommentsTotal(page.totalAll);
        setCommentsLoading(false);
      })
      .catch((err) => {
        logger.error("Failed to load comments:", err);
        if (cancelled || requestId !== commentsRequestIdRef.current) return;
        setComments([]);
        setCommentsHasMore(false);
        setCommentsNextCursor(null);
        setCommentsLoading(false);
      });

    return () => { cancelled = true; };
  }, [internalPostId, postMatchesUrl, commentSort, token]);

  const loadedCommentCount = useMemo(() => countAll(comments), [comments]);
  const totalComments = Math.max(commentsTotal, loadedCommentCount);

  const loadMoreComments = async () => {
    if (!internalPostId || commentsLoadingMore || !commentsHasMore || !commentsNextCursor) return;
    const requestId = commentsRequestIdRef.current;
    setCommentsLoadingMore(true);
    try {
      const res = await postApi.getComments(internalPostId, token, {
        sort: commentSort, cursor: commentsNextCursor,
      });
      if (requestId !== commentsRequestIdRef.current) return;
      const page = normalizeCommentPage(getResponseData(res));
      setComments((prev) => {
        const existing = new Set(prev.map((c) => String(c.id)));
        const incoming = page.comments.filter((c) => !existing.has(String(c.id)));
        return [...prev, ...incoming];
      });
      setCommentsHasMore(page.hasMore);
      setCommentsNextCursor(page.nextCursor);
      if (page.total != null) setTopLevelTotal(page.total);
      if (page.totalAll != null) setCommentsTotal(page.totalAll);
    } catch (error) {
      window.alert(error?.message || "Failed to load more comments.");
    } finally {
      setCommentsLoadingMore(false);
    }
  };

  const loadReplies = async (parentComment) => {
    if (!internalPostId || !parentComment?.id) return;
    const requestId = commentsRequestIdRef.current;
    const res = await postApi.getComments(internalPostId, token, {
      parentId: parentComment.id,
      cursor: parentComment.repliesNextCursor || undefined,
    });
    if (requestId !== commentsRequestIdRef.current) return;
    const page = normalizeCommentPage(getResponseData(res));
    setComments((prev) => attachRepliesToTree(prev, parentComment.id, page));
  };

  return {
    comments, setComments,
    commentsLoading, commentsLoadingMore, commentsHasMore,
    commentsTotal, setCommentsTotal,
    topLevelTotal, setTopLevelTotal,
    totalComments,
    loadMoreComments, loadReplies,
  };
}