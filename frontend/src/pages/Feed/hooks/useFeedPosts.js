import { useCallback, useEffect, useRef, useState } from "react";
import { postApi } from "../../../api/posts.js";
import { PAGE_SIZE, POLL_MS } from "../constants.js";
import { extractFeedPage } from "../utils.js";

// Survives Feed unmounts so returning from a post renders instantly.
let feedCache = {
  key: null,
  posts: null,
  hasMore: false,
  nextCursor: null,
};

const buildRequestKey = (token, sortBy, range, searchQuery, following) =>
  [
    token ?? "anon",
    sortBy || "new",
    range || "",
    String(searchQuery || "").trim(),
    following ? "1" : "0",
  ].join("|");

const emptyState = (key, cached) => ({
  key,
  posts: cached?.posts ?? [],
  hasMore: cached?.hasMore ?? false,
  nextCursor: cached?.nextCursor ?? null,
  loading: !cached,
  loadingMore: false,
  error: "",
});

export default function useFeedPosts({
  token,
  sortBy = "new",
  range = "",
  searchQuery = "",
  following = false,
}) {
  const requestKey = buildRequestKey(
    token,
    sortBy,
    range,
    searchQuery,
    following
  );

  const [state, setState] = useState(() => {
    const cached = feedCache.key === requestKey ? feedCache : null;
    return emptyState(requestKey, cached);
  });
  const [pending, setPending] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loadingMoreRef = useRef(false);
  const fetchingRef = useRef(false);

  const cachedNow = feedCache.key === requestKey ? feedCache : null;
  const current =
    state.key === requestKey ? state : emptyState(requestKey, cachedNow);
  const currentRef = useRef(current);

  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  useEffect(() => {
    let cancelled = false;
    const cached = feedCache.key === requestKey ? feedCache : null;
    fetchingRef.current = true;

    setState(emptyState(requestKey, cached));
    setPending(null);

    const options = {
      limit: PAGE_SIZE,
      sort: sortBy,
      range: range || undefined,
      q: searchQuery.trim() || undefined,
      following: following || undefined,
    };

    postApi
      .getFeed(token, options)
      .then((response) => {
        if (cancelled) return;
        const page = extractFeedPage(response);
        const next = {
          key: requestKey,
          posts: page.posts,
          hasMore: page.hasMore,
          nextCursor: page.nextCursor,
        };
        feedCache = next;
        setState({
          ...next,
          loading: false,
          loadingMore: false,
          error: "",
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setState((prev) => {
          if (prev.key !== requestKey) return prev;
          if (prev.posts.length > 0) {
            return { ...prev, loading: false };
          }
          return {
            ...prev,
            loading: false,
            error: err?.message || "Failed to load feed.",
          };
        });
      })
      .finally(() => {
        if (!cancelled) fetchingRef.current = false;
      });

    return () => {
      cancelled = true;
      fetchingRef.current = false;
      loadingMoreRef.current = false;
    };
  }, [requestKey, reloadKey, token, sortBy, range, searchQuery, following]);

  useEffect(() => {
    if (current.loading || current.error) return undefined;

    const timer = window.setInterval(async () => {
      if (document.hidden) return;

      try {
        const response = await postApi.getFeed(token, {
          limit: PAGE_SIZE,
          sort: "new",
          following: following || undefined,
        });
        const page = extractFeedPage(response);
        const known = new Set(
          currentRef.current.posts.map((post) => String(post.id))
        );
        const count = page.posts.filter(
          (post) => !known.has(String(post.id))
        ).length;

        if (count > 0) setPending({ count });
      } catch {
        /* ignore */
      }
    }, POLL_MS);

    return () => window.clearInterval(timer);
  }, [token, current.loading, current.error, following]);

  const reload = useCallback(() => {
    setPending(null);
    setReloadKey((value) => value + 1);
  }, []);

  const applyPending = useCallback(() => {
    setPending(null);
    setReloadKey((value) => value + 1);
  }, []);

  const loadMore = useCallback(async () => {
    const snapshot = currentRef.current;
    if (
      !token ||
      loadingMoreRef.current ||
      fetchingRef.current ||
      snapshot.key !== requestKey ||
      !snapshot.hasMore ||
      !snapshot.nextCursor
    ) {
      return;
    }

    loadingMoreRef.current = true;
    const cursor = snapshot.nextCursor;
    setState((prev) =>
      prev.key === requestKey ? { ...prev, loadingMore: true } : prev
    );

    try {
      const response = await postApi.getFeed(token, {
        limit: PAGE_SIZE,
        sort: sortBy,
        range: range || undefined,
        q: searchQuery.trim() || undefined,
        following: following || undefined,
        cursor,
      });
      const page = extractFeedPage(response);
      const latest = currentRef.current;
      if (latest.key !== requestKey) return;

      const seen = new Set(latest.posts.map((post) => String(post.id)));
      const appended = page.posts.filter(
        (post) => !seen.has(String(post.id))
      );
      const posts = [...latest.posts, ...appended];

      if (feedCache.key === requestKey) {
        feedCache = {
          key: requestKey,
          posts,
          hasMore: page.hasMore,
          nextCursor: page.nextCursor,
        };
      }

      setState((prev) =>
        prev.key !== requestKey
          ? prev
          : {
              ...prev,
              posts,
              hasMore: page.hasMore,
              nextCursor: page.nextCursor,
              loadingMore: false,
            }
      );
    } catch {
      setState((prev) =>
        prev.key === requestKey ? { ...prev, loadingMore: false } : prev
      );
    } finally {
      loadingMoreRef.current = false;
    }
  }, [token, requestKey, sortBy, range, searchQuery, following]);

  return {
    posts: current.posts,
    loading: current.loading,
    loadingMore: current.loadingMore,
    error: current.error,
    hasMore: current.hasMore,
    pending,
    reload,
    applyPending,
    loadMore,
  };
}
