import { useCallback, useEffect, useRef, useState } from "react";
import { postApi } from "../../../api/posts.js";
import { PAGE_SIZE, POLL_MS } from "../constants.js";
import { extractFeedPage } from "../utils.js";
import { readFeedCache, writeFeedCache } from "../feedCache.js";

// Keep loaded pages and one prefetched page when returning from a story.
const initialState = (key, cached) => ({
  key,
  posts: cached?.posts ?? [],
  hasMore: cached?.hasMore ?? false,
  nextCursor: cached?.nextCursor ?? null,
  loading: !cached,
  refreshing: false,
  loadingMore: false,
  loadMoreError: "",
  error: "",
  pending: null,
});

export default function useFeedPosts({
  token,
  sortBy = "for you",
  range = "",
  searchQuery = "",
  tag = "",
  followedTags = [],
  filterTags = [],
  following = false,
  enabled = true,
}) {
  const query = searchQuery.trim();
  const tagFilter = String(tag || "").trim().toLowerCase();
  const followedTagsKey = [...new Set(
    followedTags.map((value) => String(value || "").trim().toLowerCase()).filter(Boolean)
  )]
    .sort()
    .join(",");
  const filterTagsKey = [...new Set(
    filterTags.map((value) => String(value || "").trim().toLowerCase()).filter(Boolean)
  )]
    .sort()
    .join(",");
  const requestKey = JSON.stringify([
    token,
    sortBy,
    range,
    query,
    tagFilter,
    followedTagsKey,
    filterTagsKey,
    following,
  ]);
  const [state, setState] = useState(() => {
    const cached = readFeedCache();
    return initialState(requestKey, cached?.key === requestKey ? cached : null);
  });
  const [reloadKey, setReloadKey] = useState(0);
  const sessionRef = useRef(null);
  const lastReloadRef = useRef(0);

  useEffect(() => {
    if (!enabled) return undefined;

    const cachedFeed = readFeedCache();
    const cached = cachedFeed?.key === requestKey ? cachedFeed : null;
    const forceReload = reloadKey !== lastReloadRef.current;
    lastReloadRef.current = reloadKey;
    const controller = new AbortController();
    const options = {
      limit: PAGE_SIZE,
      sort: sortBy,
      range,
      q: query,
      tag: tagFilter,
      tags: followedTagsKey ? followedTagsKey.split(",") : [],
      ...(filterTagsKey ? { filterTags: filterTagsKey.split(",") } : {}),
      following,
      signal: controller.signal,
    };
    const session = {
      active: true,
      state: initialState(requestKey, cached),
      buffer: cached?.buffer ?? null,
      nextRequest: null,
      loadMore: null,
    };
    sessionRef.current = session;

    const remember = () => {
      writeFeedCache({
        key: requestKey,
        posts: session.state.posts,
        hasMore: session.state.hasMore,
        nextCursor: session.state.nextCursor,
        buffer: session.buffer,
      });
    };

    const update = (patch) => {
      if (!session.active) return;
      session.state = { ...session.state, ...patch };
      if (!session.state.loading && !session.state.error) remember();
      setState(session.state);
    };

    const prepareNext = () => {
      const cursor = session.state.nextCursor;
      if (!session.active || !session.state.hasMore || !cursor) {
        return Promise.resolve(null);
      }
      if (session.buffer?.cursor === cursor) {
        return Promise.resolve(session.buffer.page);
      }
      if (session.nextRequest) return session.nextRequest;

      session.nextRequest = postApi
        .getFeed(token, { ...options, cursor })
        .then(extractFeedPage)
        .then((page) => {
          if (!session.active) return null;
          session.buffer = { cursor, page };
          remember();
          return page;
        })
        .finally(() => {
          session.nextRequest = null;
        });
      return session.nextRequest;
    };

    const prefetch = () => {
      prepareNext().catch(() => {});
    };

    session.loadMore = async () => {
      const current = session.state;
      if (
        !session.active ||
        current.loading ||
        current.refreshing ||
        current.loadingMore ||
        !current.hasMore
      ) {
        return;
      }

      update({ loadingMore: true, loadMoreError: "" });
      try {
        const page = await prepareNext();
        if (!session.active || !page) return;

        const seen = new Set(current.posts.map((post) => String(post.id)));
        const added = page.posts.filter((post) => !seen.has(String(post.id)));
        session.buffer = null;
        update({
          posts: [...current.posts, ...added],
          hasMore: page.hasMore,
          nextCursor: page.nextCursor,
          loadingMore: false,
        });
        prefetch();
      } catch (error) {
        update({
          loadingMore: false,
          loadMoreError: error?.message || "Couldn't load more stories. Try again.",
        });
      }
    };

    if (cached && !forceReload) {
      update({});
      prefetch();
    } else {
      session.buffer = null;
      update({ refreshing: Boolean(cached) });
      postApi
        .getFeed(token, options)
        .then(extractFeedPage)
        .then((page) => {
          if (!session.active) return;
          update({ ...page, loading: false, refreshing: false });
          prefetch();
        })
        .catch((error) => {
          update({
            loading: false,
            refreshing: false,
            error: error?.message || "Failed to load feed.",
          });
        });
    }

    let polling = false;
    const checkForNew = async () => {
      if (document.hidden || session.state.loading || polling) return;
      polling = true;
      try {
        const response = await postApi.getFeed(token, { ...options, sort: "new" });
        if (!session.active) return;
        const page = extractFeedPage(response);
        const known = new Set([
          ...session.state.posts.map((post) => String(post.id)),
          ...(session.buffer?.page.posts ?? []).map((post) => String(post.id)),
        ]);
        const count = page.posts.filter((post) => !known.has(String(post.id))).length;
        update({ pending: count > 0 ? { count } : null });
      } catch {
        // Background refreshes must not interrupt reading.
      } finally {
        polling = false;
      }
    };

    const timer = window.setInterval(checkForNew, POLL_MS);
    const onVisibilityChange = () => {
      if (!document.hidden) checkForNew();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Returning to a cached feed should detect stories published in the
    // meantime right away instead of waiting for the first polling interval.
    if (cached) checkForNew();

    return () => {
      session.active = false;
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, requestKey, reloadKey, token, sortBy, range, query, tagFilter, followedTagsKey, filterTagsKey, following]);

  const loadMore = useCallback(() => sessionRef.current?.loadMore(), []);
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const cachedForRequest = readFeedCache();
  const current = state.key === requestKey
    ? state
    : initialState(
        requestKey,
        cachedForRequest?.key === requestKey ? cachedForRequest : null
      );

  return { ...current, loadMore, reload, applyPending: reload };
}
