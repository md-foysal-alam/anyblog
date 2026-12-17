import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, UserRound } from "lucide-react";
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

export default function SearchResults() {
  const { token } = useAuth();
  const [searchParams] = useSearchParams();
  const query = (searchParams.get("q") || "").trim();
  const [state, setState] = useState(null);
  const [retry, setRetry] = useState(0);
  const currentState = state?.query === query ? state : null;

  useEffect(() => {
    if (query.length < 2) return undefined;

    const controller = new AbortController();
    const load = async () => {
      try {
        const data = await searchApi.search(query, {
          signal: controller.signal,
          token,
        });
        if (!controller.signal.aborted) {
          setState({
            query,
            data: {
              users: Array.isArray(data?.users) ? data.users : [],
              posts: Array.isArray(data?.posts) ? data.posts : [],
            },
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setState({
            query,
            error: error.message || "Search is unavailable.",
          });
        }
      }
    };

    load();
    return () => controller.abort();
  }, [query, retry, token]);

  const users = currentState?.data?.users || [];
  const posts = currentState?.data?.posts || [];
  const loading =
    query.length >= 2 && !currentState?.data && !currentState?.error;
  const resultCount = users.length + posts.length;

  return (
    <>
      <Header />
      <main className="container search-results-page">
        <section className="search-results-heading">
          <span className="search-results-kicker">
            <Search size={15} aria-hidden="true" />
            Explore AnyBlog
          </span>
          <h1>Search results</h1>
          {query && (
            <p>
              Results for <strong>“{query}”</strong>
            </p>
          )}
        </section>

        {query.length < 2 && (
          <div className="search-results-state">
            Enter at least 2 characters to search for people and posts.
          </div>
        )}

        {loading && (
          <SmartLoader variant="search" label="Searching people and posts…" />
        )}

        {currentState?.error && (
          <div className="search-results-state search-results-error">
            <p>{currentState.error}</p>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setRetry((value) => value + 1)}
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
                      <Link
                        className="search-post-title"
                        to={`/${encodeURIComponent(
                          post.author.username,
                        )}/post/${encodeURIComponent(post.slug)}`}
                      >
                        {post.title || "Untitled story"}
                      </Link>
                      <p>{post.snippet}</p>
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
                No people or posts match this search. Try another name or topic.
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
