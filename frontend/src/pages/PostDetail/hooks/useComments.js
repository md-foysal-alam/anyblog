import { useEffect, useMemo, useRef, useState } from "react";
import { groupsApi } from "../../../api/groups.js";
import { postApi } from "../../../api/posts.js";
import { logger } from "../../../utils/logger.js";
import { countAll, sortRepliesNewestFirst, attachRepliesToTree } from "../utils/commentTree.js";
import { getResponseData, normalizeCommentPage } from "../utils/commentNormalize.js";

export default function useComments({
  internalPostId,
  postMatchesUrl,
  commentSort,
  token,
  groupSlug = "",
}) {
  const activeRequestKey =
    internalPostId && postMatchesUrl
      ? `${internalPostId}\u0000${commentSort || ""}\u0000${token || ""}\u0000${groupSlug || ""}`
      : null;
  const [comments, setComments] = useState([]);
  const [loadingState, setLoadingState] = useState({
    key: null,
    loading: true,
  });
  const [loadingMoreState, setLoadingMoreState] = useState({
    key: null,
    loading: false,
  });
  const [commentsHasMore, setCommentsHasMore] = useState(false);
  const [commentsNextCursor, setCommentsNextCursor] = useState(null);
  const [commentsTotal, setCommentsTotal] = useState(0);
  const [topLevelTotal, setTopLevelTotal] = useState(0);
  const commentsRequestIdRef = useRef(0);

  const commentsLoading =
    activeRequestKey === null
      ? loadingState.loading
      : loadingState.key === activeRequestKey
        ? loadingState.loading
        : true;
  const commentsLoadingMore =
    activeRequestKey === null
      ? loadingMoreState.loading
      : loadingMoreState.key === activeRequestKey && loadingMoreState.loading;

  useEffect(() => {
    if (!internalPostId || !postMatchesUrl) return undefined;
    const requestKey = activeRequestKey;
    let cancelled = false;
    const requestId = ++commentsRequestIdRef.current;
    const controller = new AbortController();

    const request = groupSlug
      ? groupsApi.comments(groupSlug, internalPostId, token, controller.signal)
      : postApi.getComments(internalPostId, token, { sort: commentSort });

    request
      .then((res) => {
        if (cancelled || requestId !== commentsRequestIdRef.current) return;
        const page = normalizeCommentPage(getResponseData(res));
        setComments(sortRepliesNewestFirst(page.comments));
        setCommentsHasMore(groupSlug ? false : page.hasMore);
        setCommentsNextCursor(groupSlug ? null : page.nextCursor);
        setTopLevelTotal(
          page.total != null ? page.total : page.comments.length
        );
        if (page.totalAll != null) setCommentsTotal(page.totalAll);
        setLoadingState({ key: requestKey, loading: false });
      })
      .catch((err) => {
        logger.error("Failed to load comments:", err);
        if (cancelled || requestId !== commentsRequestIdRef.current) return;
        setComments([]);
        setCommentsHasMore(false);
        setCommentsNextCursor(null);
        setLoadingState({ key: requestKey, loading: false });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    internalPostId,
    postMatchesUrl,
    commentSort,
    token,
    groupSlug,
    activeRequestKey,
  ]);

  const loadedCommentCount = useMemo(() => countAll(comments), [comments]);
  const totalComments = Math.max(commentsTotal, loadedCommentCount);

  const loadMoreComments = async () => {
    if (groupSlug) return;
    if (!internalPostId || commentsLoadingMore || !commentsHasMore || !commentsNextCursor) return;
    const requestId = commentsRequestIdRef.current;
    const requestKey = activeRequestKey;
    setLoadingMoreState({ key: requestKey, loading: true });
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
      setLoadingMoreState({ key: requestKey, loading: false });
    }
  };

  const loadReplies = async (parentComment) => {
    if (groupSlug) return;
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
