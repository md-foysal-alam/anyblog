import { Link } from "react-router-dom";
import { ImagePlus, PenLine } from "lucide-react";
import { getAvatarUrl } from "../utils.js";

export default function FeedComposer({ account }) {
  if (!account) {
    return (
      <section
        className="feed-composer feed-composer-guest"
        aria-label="Join anyBlog"
      >
        <span className="feed-composer-icon" aria-hidden="true">
          <PenLine />
        </span>

        <div className="feed-composer-copy">
          <strong>Have a story to share?</strong>
          <span className="muted">
            Join anyBlog to publish posts, follow writers and save stories.
          </span>
        </div>

        <div className="feed-composer-actions">
          <Link to="/signup" className="btn btn-primary btn-sm">
            Create account
          </Link>
          <Link
            to="/signin"
            state={{ from: "/" }}
            className="btn btn-ghost btn-sm"
          >
            Sign in
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      className="feed-composer feed-composer-auth"
      aria-label="Write a story"
    >
      <img
        src={getAvatarUrl(account)}
        alt=""
        className="feed-composer-avatar"
      />
      <Link to="/write" className="feed-composer-trigger">
        Share a story, idea, or update…
      </Link>
      <Link
        to="/write"
        className="btn btn-ghost btn-sm feed-composer-media-btn"
        aria-label="Add photos or videos in editor"
        title="Add photos or videos"
      >
        <ImagePlus size={16} aria-hidden="true" />
      </Link>
      <Link to="/write" className="btn btn-primary btn-sm">
        <PenLine size={14} aria-hidden="true" />
        <span>Write</span>
      </Link>
    </section>
  );
}
