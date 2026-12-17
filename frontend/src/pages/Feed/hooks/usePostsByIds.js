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
    posts: [],
    loading: false,
    error: "",
  });
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  useEffect(() => {
    if (!idsKey) {
      setState({ key: "", posts: [], loading: false, error: "" });
      return undefined;
    }

    let cancelled = false;
    const list = idsKey.split(",");
    const chunks = [];
    for (let index = 0; index < list.length; index += IDS_CHUNK_SIZE) {
      chunks.push(list.slice(index, index + IDS_CHUNK_SIZE));
    }

    setState({ key: idsKey, posts: [], loading: true, error: "" });

    Promise.all(
      chunks.map((chunk) =>
        postApi
          .getFeed(token, { ids: chunk, limit: chunk.length })
          .then(extractFeedPage)
      )
    )
      .then((pages) => {
        if (cancelled) return;
        const posts = pages.flatMap((page) => page.posts);
        setState({ key: idsKey, posts, loading: false, error: "" });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({
          key: idsKey,
          posts: [],
          loading: false,
          error: err?.message || "Failed to load stories.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [idsKey, token, reloadKey]);

  if (!idsKey) {
    return { posts: EMPTY_POSTS, loading: false, error: "", reload };
  }

  if (state.key !== idsKey) {
    return { posts: EMPTY_POSTS, loading: true, error: "", reload };
  }

  return { ...state, reload };
}
