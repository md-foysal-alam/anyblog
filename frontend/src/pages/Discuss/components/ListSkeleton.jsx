export default function ListSkeleton({ rows = 4 }) {
  return (
    <div className="discuss-inline-skeleton" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="discuss-skeleton-row">
          <span className="discuss-skeleton-avatar" />
          <span className="discuss-skeleton-lines">
            <span />
            <span />
          </span>
        </span>
      ))}
    </div>
  );
}
