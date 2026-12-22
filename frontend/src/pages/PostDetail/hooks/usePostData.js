import { useEffect, useRef, useState } from "react";
import { postApi } from "../../../api/posts.js";
import { logger } from "../../../utils/logger.js";
import { getResponseData } from "../utils/commentNormalize.js";
import { errorMessage } from "../utils/errors.js";

export default function usePostData({ urlUsername, slug, token, authLoading }) {
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [commentsTotal, setCommentsTotal] = useState(0);
  const loadedRef = useRef(null);

  useEffect(() => {
    if (authLoading) return undefined;
    const loaded = loadedRef.current;
    const sameStory =
      Boolean(loaded) && loaded.slug === slug && loaded.username === urlUsername;
    if (sameStory && loaded.token === token) return undefined;

    let cancelled = false;
    const fetchPost = async () => {
      if (!sameStory) {
        loadedRef.current = null;
        setLoading(true);
        setLoadError("");
        setPost(null);
        setCommentsTotal(0);
      }
      try {
        if (!slug || !urlUsername) throw new Error("Invalid post URL.");
        const postResponse = await postApi.getPostByPath(urlUsername, slug, token);
        const fetchedPost = getResponseData(postResponse);
        if (!fetchedPost?.id) throw new Error("Post not found.");
        if (cancelled) return;

        loadedRef.current = { username: urlUsername, slug: fetchedPost.slug, token };
        setPost(fetchedPost);

        const postCommentCount = Number(fetchedPost.commentCount);
        if (Number.isFinite(postCommentCount)) {
          setCommentsTotal((prev) => sameStory ? Math.max(prev, postCommentCount) : postCommentCount);
        }
        if (sameStory) return;
        setLoading(false);
      } catch (error) {
        if (!cancelled && !sameStory) {
          logger.error("Failed to load post:", error);
          setLoadError(errorMessage(error));
          setPost(null);
          setLoading(false);
        }
      }
    };
    fetchPost();
    return () => { cancelled = true; };
  }, [urlUsername, slug, token, authLoading]);

  return {
    post, setPost, loading, loadError,
    commentsTotal, setCommentsTotal,
  };
}