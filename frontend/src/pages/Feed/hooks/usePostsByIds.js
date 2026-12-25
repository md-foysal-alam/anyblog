import { useCallback, useEffect, useMemo, useState } from "react";
import { postApi } from "../../../api/posts.js";
import { extractFeedPage } from "../utils.js";

const IDS_CHUNK_SIZE = 80;
const EMPTY_POSTS = [];

export default function usePostsByIds(ids, token) {
  const idsKey = useMemo(
    () =>
      [...new Set((Array.isArray(ids) ? ids : []).map(String))]
        .sort()
        .join(","),
    [ids]
  );

  const [state, setState] = useState({
    key: "",
    reloadKey: 0,
    posts: [],
    loading: false,
    error: "",
  });
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  useEffect(() => {
    if (!idsKey) {
      let active = true;
      Promise.resolve().then(() => {
        if (!active) return;
        setState({
          key: "",
          reloadKey: 0,
          posts: [],
          loading: false,
          error: "",
        });
      });
      return () => {
        active = false;
      };
    }

    let cancelled = false;
    const controller = new AbortController();
    const list = idsKey.split(",");
    const chunks = [];
    for (let index = 0; index < list.length; index += IDS_CHUNK_SIZE) {
      chunks.push(list.slice(index, index + IDS_CHUNK_SIZE));
    }

    Promise.all(
      chunks.map((chunk) =>
        postApi
          .getFeed(token, {
            ids: chunk,
            limit: chunk.length,
            signal: controller.signal,
          })
          .then(extractFeedPage)
      )
    )
      .then((pages) => {
        if (cancelled) return;
        const posts = pages.flatMap((page) => page.posts);
        setState({
          key: idsKey,
          reloadKey,
          posts,
          loading: false,
          error: "",
        });
      })
      .catch((err) => {
        if (cancelled || err?.name === "AbortError") return;
        setState({
          key: idsKey,
          reloadKey,
          posts: [],
          loading: false,
          error: err?.message || "Failed to load stories.",
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [idsKey, token, reloadKey]);

  if (!idsKey) {
    return { posts: EMPTY_POSTS, loading: false, error: "", reload };
  }

  if (state.key !== idsKey || state.reloadKey !== reloadKey) {
    return { posts: EMPTY_POSTS, loading: true, error: "", reload };
  }

  return {
    posts: state.posts,
    loading: state.loading,
    error: state.error,
    reload,
  };
}
