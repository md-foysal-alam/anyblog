import { useEffect, useMemo, useState } from "react";
import { postApi } from "../../../api/posts.js";
import { extractPosts, getTags, getTimestamp } from "../../Feed/utils.js";

export default function useRelatedPosts({ post, token }) {
  const [relatedResult, setRelatedResult] = useState({
    postId: "", attempt: -1, posts: [], error: "",
  });
  const [relatedRetry, setRelatedRetry] = useState(0);

  useEffect(() => {
    if (!post?.id) return undefined;
    let cancelled = false;
    const postId = String(post.id);

    postApi.getFeed(token, { limit: 20, sort: "new" })
      .then((res) => {
        if (cancelled) return;
        setRelatedResult({ postId, attempt: relatedRetry, posts: extractPosts(res), error: "" });
      })
      .catch((error) => {
        console.error("Failed to load related stories:", error);
        if (cancelled) return;
        setRelatedResult({
          postId, attempt: relatedRetry, posts: [],
          error: "Related stories couldn't be loaded.",
        });
      });

    return () => { cancelled = true; };
  }, [post?.id, relatedRetry, token]);

  const hasRelatedResult =
    String(relatedResult.postId) === String(post?.id ?? "") &&
    relatedResult.attempt === relatedRetry;
  const relatedLoading = Boolean(post?.id && !hasRelatedResult);
  const relatedError = hasRelatedResult ? relatedResult.error : "";

  const relatedPosts = useMemo(() => {
    if (!post) return [];
    const currentTags = new Set(getTags(post).map((t) => t.toLocaleLowerCase()));
    return (hasRelatedResult ? relatedResult.posts : [])
      .filter((c) => String(c.id) !== String(post.id) && c.slug && c.author?.username)
      .map((candidate) => {
        const sharedTags = new Set(
          getTags(candidate)
            .map((t) => t.toLocaleLowerCase())
            .filter((t) => currentTags.has(t))
        ).size;
        const ca = candidate.author?.id ?? candidate.author?.username;
        const cu = post.author?.id ?? post.author?.username;
        return { post: candidate, sharedTags, sameAuthor: Boolean(ca && cu && ca === cu) };
      })
      .sort((a, b) =>
        b.sharedTags - a.sharedTags ||
        Number(b.sameAuthor) - Number(a.sameAuthor) ||
        getTimestamp(b.post.createdAt) - getTimestamp(a.post.createdAt)
      )
      .slice(0, 4)
      .map(({ post: c }) => c);
  }, [hasRelatedResult, post, relatedResult.posts]);

  return {
    relatedLoading, relatedError, relatedPosts,
    retryRelated: () => setRelatedRetry((v) => v + 1),
  };
}