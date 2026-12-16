import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import RailCard from "./RailCard.jsx";
import { FEED_LINK_STATE } from "../constants.js";
import {
  getEngagement,
  getPublicPostUrl,
  getPublicProfileUrl,
} from "../utils.js";

function AuthorLink({ author }) {
  const url = getPublicProfileUrl(author);
  const name = author?.displayName || author?.username || "Unknown author";

  if (!url) return <>{name}</>;

  return (
    <Link to={url} className="rail-author-link">
      {name}
    </Link>
  );
}

function SeeAll({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="rail-card-more">
      See all
      <ChevronRight size={12} />
    </button>
  );
}

function PostList({ posts, subtitle, hash = "" }) {
  return (
    <ol className="rail-list">
      {posts.map((post, index) => {
        const url = getPublicPostUrl(post);

        return (
          <li key={post.id}>
            <Link to={url ? `${url}${hash}` : "/"} state={FEED_LINK_STATE}>
              {post.title || "Untitled story"}
            </Link>

            <span className="muted">{subtitle(post, index)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function FeedRail({
  trendingPosts,
  risingPosts,
  bestPosts,
  discussions,
  savedCount,
  onOpenSaved,
  onSelectSort,
}) {
  const hasGlobalPosts = trendingPosts.length > 0 || risingPosts.length > 0;

  return (
    <aside className="feed-rail" aria-label="Discover">
      {hasGlobalPosts && (
        <h2 className="rail-section-label">Global discovery</h2>
      )}

      {trendingPosts.length > 0 && (
        <RailCard
          title="Trending now"
          action={<SeeAll onClick={() => onSelectSort("hot")} />}
        >
          <PostList
            posts={trendingPosts}
            subtitle={(post, i) => (
              <>
                #{i + 1} · <AuthorLink author={post.author} /> ·{" "}
                {post.commentCount ?? 0} comments
              </>
            )}
          />
        </RailCard>
      )}

      {risingPosts.length > 0 && (
        <RailCard
          title="Rising fast"
          action={<SeeAll onClick={() => onSelectSort("rising")} />}
        >
          <PostList
            posts={risingPosts}
            subtitle={(post, i) =>
              `#${i + 1} · ${post.voteCount ?? 0} votes · ${
                post.commentCount ?? 0
              } comments`
            }
          />
        </RailCard>
      )}

      {bestPosts.length > 0 && (
        <RailCard
          title="Best of the week"
          action={<SeeAll onClick={() => onSelectSort("top")} />}
        >
          <PostList
            posts={bestPosts}
            subtitle={(post, i) => (
              <>
                #{i + 1} · {Math.round(getEngagement(post))} pts ·{" "}
                <AuthorLink author={post.author} />
              </>
            )}
          />
        </RailCard>
      )}

      {discussions.length > 0 && (
        <RailCard title="Active discussions">
          <PostList
            posts={discussions}
            hash="#comments"
            subtitle={(post) => `${post.commentCount} comments`}
          />
        </RailCard>
      )}

      {/* {topWriters.length > 0 && (
        <RailCard title="Top writers">
          <ul className="rail-writers">
            {topWriters.map(({ key, author, count }) => (
              <li key={key}>
                <img
                  src={getAvatarUrl(author)}
                  alt=""
                  className="feed-avatar"
                />

                <div>
                  <Link
                    to={`/user/${encodeURIComponent(
                      author?.username || key
                    )}`}
                    className="feed-author"
                  >
                    {author?.displayName || author?.username || key}
                  </Link>

                  <span className="muted">
                    {count} {count === 1 ? "story" : "stories"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </RailCard>
      )} */}

      <RailCard title="Reading list">
        <div className="rail-reading-list">
          <p className="muted">
            {savedCount === 0
              ? "Nothing saved yet."
              : `${savedCount} saved ${
                  savedCount === 1 ? "story" : "stories"
                }`}
          </p>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenSaved}
          >
            Open reading list
          </button>
        </div>
      </RailCard>

      <div className="rail-card">
        <h3>Keyboard shortcuts</h3>

        <dl className="kbd-list">
          <dt>
            <kbd>/</kbd>
          </dt>
          <dd>Search</dd>

          <dt>
            <kbd>j</kbd> / <kbd>k</kbd>
          </dt>
          <dd>Next / previous story</dd>

          <dt>
            <kbd>o</kbd>
          </dt>
          <dd>Open story</dd>

          <dt>
            <kbd>s</kbd>
          </dt>
          <dd>Add to reading list</dd>

          <dt>
            <kbd>h</kbd>
          </dt>
          <dd>Hide / unhide story</dd>

          <dt>
            <kbd>r</kbd>
          </dt>
          <dd>Refresh feed</dd>

          <dt>
            <kbd>?</kbd>
          </dt>
          <dd>Show all shortcuts</dd>
        </dl>
      </div>
    </aside>
  );
}