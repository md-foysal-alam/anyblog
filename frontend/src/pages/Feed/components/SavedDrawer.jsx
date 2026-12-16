import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { FEED_LINK_STATE } from "../constants.js";
import {
  authorName,
  getPublicPostUrl,
  getPublicProfileUrl,
  readingTime,
} from "../utils.js";

export default function SavedDrawer({
  open,
  posts,
  onClose,
  onRemove,
  onClear,
}) {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Reading list"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="drawer-head">
          <h3>Reading list</h3>

          <div className="drawer-head-actions">
            {posts.length > 0 && (
              <button
                type="button"
                className="link-btn"
                onClick={onClear}
              >
                Clear all
              </button>
            )}

            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close"
            >
              <X />
            </button>
          </div>
        </header>

        {posts.length === 0 ? (
          <p className="muted drawer-empty">
            Nothing saved yet. Tap the bookmark icon on a story to read
            it later.
          </p>
        ) : (
          <ul className="drawer-list">
            {posts.map((post) => {
              const profileUrl = getPublicProfileUrl(post.author);

              return (
                <li key={post.id} className="drawer-item">
                  <div>
                    <Link
                      to={getPublicPostUrl(post) || "/"}
                      state={FEED_LINK_STATE}
                      onClick={onClose}
                    >
                      {post.title || "Untitled story"}
                    </Link>

                    <span className="muted">
                      {profileUrl ? (
                        <Link
                          to={profileUrl}
                          className="drawer-author-link"
                          onClick={onClose}
                        >
                          {authorName(post)}
                        </Link>
                      ) : (
                        authorName(post)
                      )}{" "}
                      · {readingTime(post.content)} min read
                    </span>
                  </div>

                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onRemove(post.id)}
                    aria-label="Remove from reading list"
                    title="Remove"
                  >
                    <X />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}