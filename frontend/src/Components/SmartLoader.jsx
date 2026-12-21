import "./SmartLoader.css";

function Skeleton({ className = "" }) {
  return <span className={`smart-skeleton ${className}`.trim()} />;
}

function ProfileSkeleton() {
  return (
    <>
      <section className="smart-profile-card">
        <Skeleton className="smart-profile-cover" />
        <div className="smart-profile-body">
          <Skeleton className="smart-profile-avatar" />
          <div className="smart-profile-copy">
            <Skeleton className="smart-line smart-line-name" />
            <Skeleton className="smart-line smart-line-short" />
            <Skeleton className="smart-line smart-line-medium" />
          </div>
        </div>
      </section>
      <section className="smart-profile-stats">
        <Skeleton className="smart-line" />
        <Skeleton className="smart-line" />
        <Skeleton className="smart-line" />
      </section>
      <section className="smart-profile-posts">
        <Skeleton className="smart-line smart-line-heading" />
        {[0, 1, 2].map((item) => (
          <div className="smart-profile-post" key={item}>
            <Skeleton className="smart-line smart-line-medium" />
            <Skeleton className="smart-line smart-line-short" />
          </div>
        ))}
      </section>
    </>
  );
}

function SearchSkeleton() {
  return (
    <>
      <div className="smart-search-people">
        {[0, 1, 2].map((item) => (
          <div className="smart-search-person" key={item}>
            <Skeleton className="smart-search-avatar" />
            <div className="smart-search-copy">
              <Skeleton className="smart-line smart-line-medium" />
              <Skeleton className="smart-line smart-line-short" />
            </div>
          </div>
        ))}
      </div>
      <div className="smart-search-posts">
        {[0, 1, 2].map((item) => (
          <div className="smart-search-post" key={item}>
            <Skeleton className="smart-line smart-line-heading" />
            <Skeleton className="smart-line" />
            <Skeleton className="smart-line smart-line-short" />
          </div>
        ))}
      </div>
    </>
  );
}

function NotificationsSkeleton() {
  return (
    <div className="smart-notifications">
      {[0, 1, 2, 3, 4].map((item) => (
        <div className="smart-notification" key={item}>
          <Skeleton className="smart-notification-avatar" />
          <div className="smart-notification-copy">
            <Skeleton className="smart-line" />
            <Skeleton className="smart-line smart-line-short" />
          </div>
        </div>
      ))}
    </div>
  );
}

function RelatedSkeleton() {
  return (
    <div className="smart-related-stories">
      {[0, 1, 2].map((item) => (
        <div className="smart-related-story" key={item}>
          <Skeleton className="smart-line smart-line-medium" />
          <Skeleton className="smart-line smart-line-short" />
        </div>
      ))}
    </div>
  );
}

function ConnectionsSkeleton() {
  return (
    <div className="smart-connections">
      {[0, 1, 2, 3, 4].map((item) => (
        <div className="smart-connection" key={item}>
          <Skeleton className="smart-connection-avatar" />
          <div className="smart-connection-copy">
            <Skeleton className="smart-line smart-line-medium" />
            <Skeleton className="smart-line smart-line-short" />
          </div>
          <Skeleton className="smart-connection-action" />
        </div>
      ))}
    </div>
  );
}

function StorySkeleton() {
  return (
    <div className="smart-story-layout">
      <div className="smart-story-actions">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton className="smart-story-action" key={item} />
        ))}
      </div>
      <div className="smart-story-content">
        <section className="smart-story-card">
          <Skeleton className="smart-line smart-line-medium" />
          <Skeleton className="smart-line smart-line-title" />
          <Skeleton className="smart-line" />
          <Skeleton className="smart-line" />
          <Skeleton className="smart-line smart-line-medium" />
          <Skeleton className="smart-line" />
          <Skeleton className="smart-line smart-line-short" />
        </section>
        <section className="smart-story-card smart-story-comments">
          <Skeleton className="smart-line smart-line-heading" />
          {[0, 1, 2].map((item) => (
            <Skeleton className="smart-line" key={item} />
          ))}
        </section>
      </div>
      <div className="smart-story-aside">
        <section className="smart-story-card">
          <Skeleton className="smart-line smart-line-medium" />
          <Skeleton className="smart-line" />
          <Skeleton className="smart-line smart-line-short" />
        </section>
        <section className="smart-story-card">
          <Skeleton className="smart-line smart-line-heading" />
          {[0, 1, 2].map((item) => (
            <Skeleton className="smart-line" key={item} />
          ))}
        </section>
      </div>
    </div>
  );
}

const VARIANTS = {
  profile: ProfileSkeleton,
  search: SearchSkeleton,
  notifications: NotificationsSkeleton,
  related: RelatedSkeleton,
  connections: ConnectionsSkeleton,
  story: StorySkeleton,
};

export default function SmartLoader({ variant, label = "Loading content…" }) {
  const Content = VARIANTS[variant];

  if (!Content) {
    throw new Error(`Unknown smart loader variant: ${variant}`);
  }

  return (
    <div
      className={`smart-loader smart-loader-${variant}`}
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      <div aria-hidden="true">
        <Content />
      </div>
    </div>
  );
}
