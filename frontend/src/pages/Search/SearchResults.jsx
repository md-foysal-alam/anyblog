import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Hash, Search, UserRound } from "lucide-react";
import Header from "../../Components/Header.jsx";
import SmartLoader from "../../Components/SmartLoader.jsx";
import { searchApi } from "../../api/search.js";
import { useAuth } from "../../context/AuthContext.jsx";
import "./Search.css";

const avatarUrl = (user) =>
  user.avatarUrl ||
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    user.displayName || user.username || "user",
  )}&background=af6a51&color=fff`;

const tagHref = (name) => `/search?tag=${encodeURIComponent(name)}`;
const postHref = (post) =>
  `/${encodeURIComponent(post.author.username)}/post/${encodeURIComponent(
    post.slug,
  )}`;

export default function SearchResults() {
  const { token } = useAuth();
  const [searchParams] = useSearchParams();

  // /search?tag=react shows every post with that tag.
  // /search?q=react shows people, tags and posts matching the text.
  const tag = (searchParams.get("tag") || "").replace(/^#+/, "").trim();
  const query = (searchParams.get("q") || "").trim();
  const enabled = tag ? true : query.length >= 2;
  const key = tag ? `tag:${tag}` : `q:${query}`;

  const [state, setState] = useState(null);
  const [retry, setRetry] = useState(0);
  const currentState = state?.key === key ? state : null;

  useEffect(() => {
    if (!enabled) return undefined;

    const controller = new AbortController();
    const options = { signal: controller.signal, token };

    const load = async () => {
      try {
        const data = tag
          ? await searchApi.byTag(tag, options)
          : await searchApi.search(query, options);

        if (!controller.signal.aborted) {
          setState({
            key,
            data: {
              users: Array.isArray(data?.users) ? data.users : [],
              posts: Array.isArray(data?.posts) ? data.posts : [],
              tags: Array.isArray(data?.tags) ? data.tags : [],
            },
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setState({
            key,
            error: error.message || "Search is unavailable.",
          });
        }
      }
    };

    load();
    return () => controller.abort();
  }, [enabled, key, query, tag, retry, token]);

  const users = currentState?.data?.users || [];
  const posts = currentState?.data?.posts || [];
  const tags = currentState?.data?.tags || [];
  const loading = enabled && !currentState;
  const resultCount = users.length + posts.length;

  return (
    <>
      <Header />
      <main className="container search-results-page">
        <section className="search-results-heading">
          <span className="search-results-kicker">
            {tag ? (
              <Hash size={15} aria-hidden="true" />
            ) : (
              <Search size={15} aria-hidden="true" />
            )}
            {tag ? "Tag" : "Explore AnyBlog"}
          </span>
          <h1>{tag ? `#${tag}` : "Search results"}</h1>
          {!tag && query && (
            <p>
              Results for <strong>“{query}”</strong>
            </p>
          )}
        </section>

        {!enabled && (
          <div className="search-results-state">
            Enter at least 2 characters to search for people, tags and posts.
          </div>
        )}

        {loading && (
          <SmartLoader
            variant="search"
            label={tag ? `Loading posts tagged #${tag}…` : "Searching…"}
          />
        )}

        {currentState?.error && (
          <div className="search-results-state search-results-error">
            <p>{currentState.error}</p>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setState(null);
                setRetry((value) => value + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}

        {currentState?.data && (
          <>
            <p className="search-results-count">
              {resultCount} {resultCount === 1 ? "result" : "results"}
            </p>

            {tags.length > 0 && (
              <section className="search-result-section">
                <h2>Tags</h2>
                <div className="search-tag-list">
                  {tags.map((item) => (
                    <Link
                      key={item.name}
                      className="search-tag-chip"
                      to={tagHref(item.name)}
                    >
                      <Hash size={14} aria-hidden="true" />
                      {item.name}
                      <small>{item.count}</small>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {users.length > 0 && (
              <section className="search-result-section">
                <h2>People</h2>
                <div className="search-people-grid">
                  {users.map((user) => (
                    <Link
                      key={user.id}
                      className="search-person-card"
                      to={`/user/${encodeURIComponent(user.username)}`}
                    >
                      <img
                        src={avatarUrl(user)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                      <span>
                        <strong>{user.displayName || user.username}</strong>
                        <small>@{user.username}</small>
                      </span>
                      <UserRound aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {posts.length > 0 && (
              <section className="search-result-section">
                <h2>Posts</h2>
                <div className="search-post-list">
                  {posts.map((post) => (
                    <article className="search-post-card" key={post.id}>
                      <Link className="search-post-title" to={postHref(post)}>
                        {post.title || "Untitled story"}
                      </Link>
                      <p>{post.snippet}</p>

                      {post.tags?.length > 0 && (
                        <div className="search-tag-list search-tag-list-sm">
                          {post.tags.slice(0, 5).map((name) => (
                            <Link
                              key={name}
                              className="search-tag-chip"
                              to={tagHref(name)}
                            >
                              #{name}
                            </Link>
                          ))}
                        </div>
                      )}

                      <Link
                        className="search-post-author"
                        to={`/user/${encodeURIComponent(post.author.username)}`}
                      >
                        <img
                          src={avatarUrl(post.author)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                        {post.author.displayName || post.author.username}
                      </Link>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {resultCount === 0 && (
              <div className="search-results-state">
                {tag
                  ? `No posts use the tag #${tag} yet.`
                  : "Nothing matches this search. Try another name, tag or topic."}
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}