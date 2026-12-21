export default function SkeletonCard() {
  return (
    <div className="post-card skeleton" aria-hidden="true">
      <div className="post-card-inner">
        <div className="post-avatar-col">
          <div className="sk-line sk-avatar" />
        </div>

        <div className="post-main">
          <div className="sk-line sk-short" />
          <div className="sk-line sk-title" />
          <div className="sk-line" />
          <div className="sk-line sk-mid" />
          <div className="sk-line sk-footer" />
        </div>
      </div>
    </div>
  );
}
