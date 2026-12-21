import { Link } from "react-router-dom";
import { PenLine, SquarePen } from "lucide-react";
import { buildProfilePath } from "../../../api/postUrl.js";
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

  const displayName = account.displayName || account.username || "there";
  const firstName = String(displayName).trim().split(/\s+/)[0] || "there";
  const profileUrl = buildProfilePath(account.username) || "/dashboard";

  return (
    <section className="feed-composer" aria-label="Create a post">
      <Link
        to={profileUrl}
        className="feed-composer-avatar"
        aria-label="Open your profile"
      >
        <img src={getAvatarUrl(account)} alt="" />
      </Link>

      <Link to="/write" className="feed-composer-prompt">
        <PenLine aria-hidden="true" />
        <span>Share a story or idea, {firstName}…</span>
      </Link>

      <Link to="/write" className="btn btn-primary btn-sm feed-composer-write">
        <SquarePen aria-hidden="true" />
        <span>Write</span>
      </Link>
    </section>
  );
}
