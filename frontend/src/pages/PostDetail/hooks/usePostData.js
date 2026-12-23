import { useEffect, useRef, useState } from "react";
import { postApi } from "../../../api/posts.js";
import { logger } from "../../../utils/logger.js";
import { getResponseData } from "../utils/commentNormalize.js";
import { errorMessage } from "../utils/errors.js";
import { getPageCache, setPageCache } from "../../../utils/pageCache.js";

const cacheKeyFor = (urlUsername, slug, token) =>
  `post:${urlUsername || ""}:${slug || ""}:${token || "guest"}`;

export default function usePostData({ urlUsername, slug, token, authLoading }) {
  const cacheKey = cacheKeyFor(urlUsername, slug, token);
  const cachedPost = getPageCache(cacheKey);
  const [post, setPost] = useState(() => cachedPost ?? null);
  const [loading, setLoading] = useState(() => !cachedPost);
  const [loadError, setLoadError] = useState("");
  const [commentsTotal, setCommentsTotal] = useState(
    () => Number(cachedPost?.commentCount) || 0
  );
  const loadedRef = useRef(null);

  useEffect(() => {
    if (authLoading) return undefined;
    const loaded = loadedRef.current;
    const sameStory =
      Boolean(loaded) && loaded.slug === slug && loaded.username === urlUsername;
    if (sameStory && loaded.token === token) return undefined;

    const cached = getPageCache(cacheKey);
    const hadData = Boolean(cached) || sameStory;
    let cancelled = false;
    const fetchPost = async () => {
      if (!hadData) {
        loadedRef.current = null;
        setLoading(true);
        setLoadError("");
        setPost(null);
        setCommentsTotal(0);
      } else if (cached && !sameStory) {
        setPost(cached);
        setLoading(false);
      }
      try {
        if (!slug || !urlUsername) throw new Error("Invalid post URL.");
        const postResponse = await postApi.getPostByPath(urlUsername, slug, token);
        const fetchedPost = getResponseData(postResponse);
        if (!fetchedPost?.id) throw new Error("Post not found.");
        if (cancelled) return;

        loadedRef.current = { username: urlUsername, slug: fetchedPost.slug, token };
        setPost(fetchedPost);
        setPageCache(cacheKey, fetchedPost);

        const postCommentCount = Number(fetchedPost.commentCount);
        if (Number.isFinite(postCommentCount)) {
          setCommentsTotal((prev) => sameStory ? Math.max(prev, postCommentCount) : postCommentCount);
        }
        setLoading(false);
      } catch (error) {
        if (!cancelled && !hadData) {
          logger.error("Failed to load post:", error);
          setLoadError(errorMessage(error));
          setPost(null);
          setLoading(false);
        } else if (!cancelled) {
          setLoading(false);
        }
      }
    };
    fetchPost();
    return () => { cancelled = true; };
  }, [urlUsername, slug, token, authLoading, cacheKey]);

  return {
    post, setPost, loading, loadError,
    commentsTotal, setCommentsTotal,
  };
}