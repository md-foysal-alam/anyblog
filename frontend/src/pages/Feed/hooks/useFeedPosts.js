import { useCallback, useEffect, useRef, useState } from "react";
import { postApi } from "../../../api/posts.js";
import { POLL_MS } from "../constants.js";
import { extractPosts } from "../utils.js";

// Survives Feed unmounts so returning from a post renders instantly.
let feedCache = { token: undefined, posts: null };

const cachedFeed = (token) =>
  feedCache.posts && feedCache.token === token ? feedCache : null;

export default function useFeedPosts(token) {
  const [posts, setPosts] = useState(() => cachedFeed(token)?.posts ?? []);
  const [pending, setPending] = useState(null);
  const [loading, setLoading] = useState(() => !cachedFeed(token));
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const knownIdsRef = useRef(new Set(posts.map((p) => String(p.id))));

  useEffect(() => {
    knownIdsRef.current = new Set(posts.map((p) => String(p.id)));
  }, [posts]);

  useEffect(() => {
    let cancelled = false;
    const cached = cachedFeed(token);
    const force = reloadKey > 0;

    // Cached posts stay on screen; the refetch below only refreshes them.
    if (!cached || force) {
      setLoading(true);
    }
    setError("");
    setPending(null);

    postApi
      .getFeed(token)
      .then((response) => {
        if (cancelled) return;
        const next = extractPosts(response);
        feedCache = { token, posts: next };
        setPosts(next);
      })
      .catch((err) => {
        if (!cancelled && !cached) {
          setError(err?.message || "Failed to load feed.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, reloadKey]);

  useEffect(() => {
    if (loading || error) return undefined;

    const timer = window.setInterval(async () => {
      if (document.hidden) return;

      try {
        const fresh = extractPosts(await postApi.getFeed(token));
        const count = fresh.filter(
          (post) => !knownIdsRef.current.has(String(post.id))
        ).length;

        if (count > 0) setPending({ posts: fresh, count });
      } catch {
        /* ignore */
      }
    }, POLL_MS);

    return () => window.clearInterval(timer);
  }, [token, loading, error]);

  const reload = useCallback(
    () => setReloadKey((value) => value + 1),
    []
  );

  const applyPending = useCallback(() => {
    if (!pending) return;
    feedCache = { token, posts: pending.posts };
    setPosts(pending.posts);
    setPending(null);
  }, [pending, token]);

  return { posts, loading, error, pending, reload, applyPending };
}
