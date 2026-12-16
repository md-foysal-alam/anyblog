import { useCallback, useEffect, useRef, useState } from "react";
import { PAGE_SIZE } from "../constants.js";

// Remembers how many posts were revealed so returning from a post keeps them.
let lastView = { resetKey: null, visibleCount: PAGE_SIZE };

export default function useInfiniteScroll(total, resetKey) {
  const [view, setView] = useState(() => ({
    resetKey,
    visibleCount:
      lastView.resetKey === resetKey ? lastView.visibleCount : PAGE_SIZE,
  }));
  const sentinelRef = useRef(null);

  const visibleCount =
    view.resetKey === resetKey ? view.visibleCount : PAGE_SIZE;
  const hasMore = visibleCount < total;

  const loadMore = useCallback(() => {
    setView((current) => {
      const base =
        current.resetKey === resetKey ? current.visibleCount : PAGE_SIZE;
      const next = base + PAGE_SIZE;
      lastView = { resetKey, visibleCount: next };
      return { resetKey, visibleCount: next };
    });
  }, [resetKey]);

  useEffect(() => {
    const node = sentinelRef.current;

    if (!node || !hasMore || typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "400px" }
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, [hasMore, visibleCount, loadMore]);

  return { visibleCount, hasMore, sentinelRef, loadMore };
}
