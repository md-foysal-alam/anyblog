import { useEffect, useRef } from "react";

export default function useInfiniteScroll({
  hasMore,
  loading,
  pageKey,
  onLoadMore,
}) {
  const sentinelRef = useRef(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading) return undefined;
    if (typeof IntersectionObserver === "undefined") return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoadMore();
      },
      { rootMargin: "0px 0px 1200px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, pageKey, onLoadMore]);

  return { sentinelRef };
}
