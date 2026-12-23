import { useCallback, useEffect, useState } from "react";
import { groupsApi } from "../../../api/groups.js";

const PUBLIC_GROUP_PAGE_SIZE = 5;

/**
 * Loads the latest posts from public groups for the home feed. Private group
 * posts are never returned by the API endpoint.
 */
export default function usePublicGroupPosts({ token, enabled = true }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;

    const controller = new AbortController();
    setLoading(true);
    setError("");

    groupsApi
      .publicFeed({
        token,
        limit: PUBLIC_GROUP_PAGE_SIZE,
        offset: 0,
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        const data = res?.data ?? res;
        setPosts(Array.isArray(data?.posts) ? data.posts : []);
        setHasMore(Boolean(data?.hasMore));
        setNextOffset(Number(data?.nextOffset) || 0);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        setError(err?.message || "Couldn't load public group posts.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [enabled, token, reloadKey]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const res = await groupsApi.publicFeed({
        token,
        limit: PUBLIC_GROUP_PAGE_SIZE,
        offset: nextOffset,
      });
      const data = res?.data ?? res;
      setPosts((current) => [
        ...current,
        ...(Array.isArray(data?.posts) ? data.posts : []),
      ]);
      setHasMore(Boolean(data?.hasMore));
      setNextOffset(Number(data?.nextOffset) || 0);
    } catch (err) {
      setError(err?.message || "Couldn't load more group posts.");
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, nextOffset, token]);

  const toggleLike = useCallback(
    async (post) => {
      const slug = post?.group?.slug;
      if (!token || !slug) return;
      try {
        const res = await groupsApi.toggleReaction(slug, post.id, token);
        const data = res?.data ?? res;
        setPosts((current) =>
          current.map((item) =>
            item.id === post.id
              ? {
                  ...item,
                  likedByMe: Boolean(data?.liked),
                  reactionCount: Number(data?.reactionCount) || 0,
                }
              : item
          )
        );
      } catch (err) {
        setError(err?.message || "Couldn't update your reaction.");
      }
    },
    [token]
  );

  const deletePost = useCallback(
    async (post) => {
      const slug = post?.group?.slug;
      if (!token || !slug) return;
      try {
        await groupsApi.deletePost(slug, post.id, token);
        setPosts((current) => current.filter((item) => item.id !== post.id));
      } catch (err) {
        setError(err?.message || "Couldn't delete this post.");
      }
    },
    [token]
  );

  const updateCommentCount = useCallback((postId, delta) => {
    setPosts((current) =>
      current.map((item) =>
        item.id === postId
          ? {
              ...item,
              commentCount: Math.max(0, (item.commentCount || 0) + delta),
            }
          : item
      )
    );
  }, []);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  return {
    posts,
    loading,
    error,
    hasMore,
    loadingMore,
    loadMore,
    reload,
    toggleLike,
    deletePost,
    updateCommentCount,
  };
}
