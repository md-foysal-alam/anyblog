import { useCallback, useEffect, useState } from "react";
import { groupsApi } from "../../../api/groups.js";
import { getPageCache, setPageCache } from "../../../utils/pageCache.js";
import { POLL_MS } from "../constants.js";

const PUBLIC_GROUP_PAGE_SIZE = 5;

// Event fired after any group post/comment/reaction mutation so open group
// feeds refresh immediately instead of waiting for the next poll.
export const notifyGroupFeedChanged = () => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("anyblog:group-feed-changed"));
};

/**
 * Loads the latest posts from public groups for the home feed and the Groups
 * discover feed. Private group posts are never returned by the API endpoint.
 * Results are kept in the session cache so returning to a page shows content
 * immediately while a background refresh updates it.
 */
export default function usePublicGroupPosts({ token, enabled = true, pageSize = PUBLIC_GROUP_PAGE_SIZE } = {}) {
  const cacheKey = `groups:public-feed:${token || "guest"}:${pageSize}`;
  const cached = enabled ? getPageCache(cacheKey) : null;

  const [posts, setPosts] = useState(() => cached?.posts ?? []);
  const [loading, setLoading] = useState(() => !cached);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(() => cached?.hasMore ?? false);
  const [nextOffset, setNextOffset] = useState(() => cached?.nextOffset ?? 0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState(() => Boolean(cached));

  useEffect(() => {
    if (!enabled) return undefined;
    const onChange = () => setReloadKey((value) => value + 1);
    window.addEventListener("anyblog:group-feed-changed", onChange);
    return () => window.removeEventListener("anyblog:group-feed-changed", onChange);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;

    const cachedNow = getPageCache(cacheKey);
    if (cachedNow) {
      setPosts(cachedNow.posts ?? []);
      setHasMore(Boolean(cachedNow.hasMore));
      setNextOffset(Number(cachedNow.nextOffset) || 0);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError("");

    const controller = new AbortController();
    groupsApi
      .publicFeed({
        token,
        limit: pageSize,
        offset: 0,
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        const data = res?.data ?? res;
        const nextPosts = Array.isArray(data?.posts) ? data.posts : [];
        const nextHasMore = Boolean(data?.hasMore);
        const nextOffsetValue = Number(data?.nextOffset) || 0;
        setPosts(nextPosts);
        setHasMore(nextHasMore);
        setNextOffset(nextOffsetValue);
        setLoaded(true);
        setPageCache(cacheKey, {
          posts: nextPosts,
          hasMore: nextHasMore,
          nextOffset: nextOffsetValue,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        if (!cachedNow) {
          setError(err?.message || "Couldn't load public group posts.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [enabled, token, reloadKey, cacheKey, pageSize]);

  useEffect(() => {
    if (!enabled || !loaded) return;
    setPageCache(cacheKey, { posts, hasMore, nextOffset });
  }, [enabled, loaded, cacheKey, posts, hasMore, nextOffset]);

  // Keep the discover feed live: poll for new/updated posts while the page is
  // visible, and refresh as soon as the tab comes back into focus.
  useEffect(() => {
    if (!enabled) return undefined;

    const poll = async () => {
      if (document.hidden) return;
      try {
        const res = await groupsApi.publicFeed({
          token,
          limit: pageSize,
          offset: 0,
        });
        const data = res?.data ?? res;
        const fresh = Array.isArray(data?.posts) ? data.posts : [];
        if (fresh.length === 0) return;
        setPosts((current) => {
          const byId = new Map(current.map((post) => [String(post.id), post]));
          let changed = false;
          for (const post of fresh) {
            const existing = byId.get(String(post.id));
            // New posts appear at the top; existing posts update their
            // like/comment counts while keeping locally loaded older pages.
            if (!existing || existing.commentCount !== post.commentCount ||
                existing.reactionCount !== post.reactionCount ||
                existing.likedByMe !== post.likedByMe ||
                existing.voteCount !== post.voteCount ||
                existing.myVote !== post.myVote) {
              byId.set(String(post.id), post);
              changed = true;
            }
          }
          if (!changed) return current;
          const next = [
            ...fresh.map((post) => byId.get(String(post.id))),
            ...current.filter(
              (post) => !fresh.some((item) => String(item.id) === String(post.id))
            ),
          ];
          return next;
        });
      } catch {
        // Background polling must never disturb the visible feed.
      }
    };

    const timer = window.setInterval(poll, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [enabled, token, pageSize]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const res = await groupsApi.publicFeed({
        token,
        limit: pageSize,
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
  }, [hasMore, loadingMore, nextOffset, token, pageSize]);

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

  const updateReaction = useCallback((post, liked, count) => {
    if (!post?.id) return;
    setPosts((current) =>
      current.map((item) =>
        String(item.id) === String(post.id)
          ? {
              ...item,
              likedByMe: Boolean(liked),
              reactionCount: Number(count) || 0,
            }
          : item
      )
    );
  }, []);

  const updateVote = useCallback((post, myVote, voteCount) => {
    if (!post?.id) return;
    setPosts((current) =>
      current.map((item) =>
        String(item.id) === String(post.id)
          ? {
              ...item,
              myVote: myVote ?? null,
              voteCount: Number(voteCount) || 0,
            }
          : item
      )
    );
  }, []);

  const updatePost = useCallback((post) => {
    if (!post?.id) return;
    setPosts((current) =>
      current.map((item) =>
        String(item.id) === String(post.id) ? { ...item, ...post } : item
      )
    );
  }, []);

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
    updateReaction,
    updateVote,
    updatePost,
    updateCommentCount,
  };
}
