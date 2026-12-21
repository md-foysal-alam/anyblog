import { Link } from "react-router-dom";
import { PenLine} from "lucide-react";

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

}
