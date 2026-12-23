import { useEffect, useMemo, useState } from "react";
import { postApi } from "../../../api/posts.js";
import { extractPosts } from "../../Feed/utils.js";
import { logger } from "../../../utils/logger.js";

// Server-ranked recommendations: shared tags, same author, viewer affinity
// and engagement. The current post is excluded server-side as well.
export default function useRelatedPosts({ post, token, enabled = true }) {
  const [relatedResult, setRelatedResult] = useState({
    postId: "", attempt: -1, posts: [], error: "",
  });
  const [relatedRetry, setRelatedRetry] = useState(0);

  useEffect(() => {
    if (!enabled || !post?.id) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    const postId = String(post.id);

    postApi
      .getRelatedPosts(postId, token, { limit: 6, signal: controller.signal })
      .then((res) => {
        if (cancelled) return;
        setRelatedResult({
          postId,
          attempt: relatedRetry,
          posts: extractPosts(res),
          error: "",
        });
      })
      .catch((error) => {
        if (cancelled || error?.name === "AbortError") return;
        logger.error("Failed to load related stories:", error);
        setRelatedResult({
          postId,
          attempt: relatedRetry,
          posts: [],
          error: "Related stories couldn't be loaded.",
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [post?.id, relatedRetry, token, enabled]);

  const hasRelatedResult =
    String(relatedResult.postId) === String(post?.id ?? "") &&
    relatedResult.attempt === relatedRetry;
  const relatedLoading = Boolean(enabled && post?.id && !hasRelatedResult);
  const relatedError = hasRelatedResult ? relatedResult.error : "";

  const relatedPosts = useMemo(() => {
    if (!enabled || !post) return [];
    return (hasRelatedResult ? relatedResult.posts : [])
      .filter(
        (candidate) =>
          String(candidate.id) !== String(post.id) &&
          candidate.slug &&
          candidate.author?.username
      )
      .slice(0, 4);
  }, [enabled, hasRelatedResult, post, relatedResult.posts]);

  return {
    relatedLoading,
    relatedError,
    relatedPosts,
    retryRelated: () => setRelatedRetry((v) => v + 1),
  };
}
