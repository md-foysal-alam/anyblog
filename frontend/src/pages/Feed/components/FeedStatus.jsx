import { Newspaper } from "lucide-react";
import SkeletonCard from "./SkeletonCard.jsx";

export default function FeedStatus({
  loading,
  error,
  totalPosts,
  resultCount,
  emptyMessage,
  showReviewHidden,
  hiddenCount,
  onRetry,
  onReviewHidden,
  isFiltered = false,
  hasMore = false,
}) {
  const isEmpty =
    !loading && !error && !hasMore && resultCount === 0;

  return (
    <>
      {loading && totalPosts === 0 && (
        <div
          className="feed-list"
          role="status"
          aria-label="Loading stories"
          aria-busy="true"
        >
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {!loading && error && (
        <div className="alert alert-error">
          {error}{" "}
          <button type="button" className="link-btn" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}

      {isEmpty && (
        <div className="empty-state">
          <span className="empty-state-icon" aria-hidden="true">
            <Newspaper />
          </span>

          <p className="muted">
            {totalPosts === 0 && !isFiltered
              ? "No posts yet. Be the first to write one!"
              : emptyMessage}
          </p>

          {showReviewHidden && hiddenCount > 0 && (
            <button
              type="button"
              className="link-btn"
              onClick={onReviewHidden}
            >
              Review {hiddenCount} hidden
            </button>
          )}
        </div>
      )}
    </>
  );
}
