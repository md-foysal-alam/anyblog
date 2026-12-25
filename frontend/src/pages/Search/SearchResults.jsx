import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Globe2, Hash, Lock, Search, UserRound, Users } from "lucide-react";
import Header from "../../Components/Header.jsx";
import SmartLoader from "../../Components/SmartLoader.jsx";
import { searchApi } from "../../api/search.js";
import { useAuth } from "../../context/AuthContext.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import { getAvatarUrl as avatarUrl } from "../../utils/avatar.js";
import { getOptimizedImageUrl } from "../../api/mediaUrl.js";
import "./Search.css";

const PAGE_SIZE = 20;
const EMPTY_DATA = { users: [], groups: [], tags: [], posts: [] };

export default function SearchResults() {
  const { token } = useAuth();
  const [searchParams] = useSearchParams();

  const query = (searchParams.get("q") || "").trim();
  const tagParam = (searchParams.get("tag") || "")
    .trim()
    .replace(/^#+/, "")
    .trim()
    .toLowerCase();

  const isTagSearch = tagParam.length >= 1;
  const searchTerm = isTagSearch ? tagParam : query;
  const canSearch = isTagSearch || query.length >= 2;
  const searchKey = `${isTagSearch ? "tag" : "q"}:${searchTerm}`;

  usePageMeta({
    title: isTagSearch
      ? `#${tagParam} stories and people`
      : query
        ? `Search results for “${query}”`
        : "Search",
    description: isTagSearch
      ? `People and stories tagged #${tagParam} on anyBlog.`
      : query
        ? `Search results for “${query}” across people, tags, and stories on anyBlog.`
        : "Search people, tags, and stories on anyBlog.",
    path: "/search",
    noindex: true,
  });

  const [data, setData] = useState({
    key: "",
    ...EMPTY_DATA,
    hasMore: false,
    nextOffset: 0,
  });
  const [status, setStatus] = useState("idle"); // idle | loading | loadingMore | ready | error
  const [error, setError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [retry, setRetry] = useState(0);

  const sentinelRef = useRef(null);

  // Refs let `loadMore` stay referentially stable (empty deps) while always
  // reading the latest values. They are synced in an effect below, never
  // during render.
  const dataRef = useRef(data);
  const statusRef = useRef(status);
  const searchKeyRef = useRef(searchKey);
  const searchTermRef = useRef(searchTerm);
  const tokenRef = useRef(token);
  const isTagSearchRef = useRef(isTagSearch);

  // Keep refs in sync with the latest render output.
  // Runs after every render, before any user interaction can fire.
  useEffect(() => {
    dataRef.current = data;
    statusRef.current = status;
    searchKeyRef.current = searchKey;
    searchTermRef.current = searchTerm;
    tokenRef.current = token;
    isTagSearchRef.current = isTagSearch;
  });

  const activeData =
    data.key === searchKey
      ? data
      : { key: searchKey, ...EMPTY_DATA, hasMore: false, nextOffset: 0 };

  // Initial load whenever the search key changes.
  useEffect(() => {
    let cancelled = false;
    let controller = null;

    Promise.resolve().then(() => {
      if (cancelled) return;
      if (!canSearch) {
        setStatus("idle");
        setError("");
        setLoadMoreError("");
        setData({ key: searchKey, ...EMPTY_DATA, hasMore: false, nextOffset: 0 });
        return;
      }

      controller = new AbortController();
      setStatus("loading");
      setError("");
      setLoadMoreError("");
      setData({ key: searchKey, ...EMPTY_DATA, hasMore: false, nextOffset: 0 });

      const fetcher = isTagSearch ? searchApi.byTag : searchApi.search;

      fetcher(searchTerm, {
        signal: controller.signal,
        token,
        offset: 0,
        limit: PAGE_SIZE,
      })
        .then((result) => {
          if (controller.signal.aborted) return;
          setData({
            key: searchKey,
            users: result.users,
            groups: result.groups,
            tags: result.tags,
            posts: result.posts,
            hasMore: result.pagination.hasMore,
            nextOffset: result.pagination.nextOffset,
          });
          setStatus("ready");
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setError(err.message || "Search is unavailable.");
          setStatus("error");
        });
    });

    return () => {
      cancelled = true;
      controller?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey, canSearch, retry]);

  // Load next page of posts.
  const loadMore = useCallback(() => {
    if (statusRef.current !== "ready") return;
    const current = dataRef.current;
    if (current.key !== searchKeyRef.current || !current.hasMore) return;

    statusRef.current = "loadingMore";
    setStatus("loadingMore");
    setLoadMoreError("");

    const fetcher = isTagSearchRef.current ? searchApi.byTag : searchApi.search;

    fetcher(searchTermRef.current, {
      token: tokenRef.current,
      offset: current.nextOffset,
      limit: PAGE_SIZE,
    })
      .then((result) => {
        if (dataRef.current.key !== searchKeyRef.current) return;
        setData((prev) => {
          if (prev.key !== searchKeyRef.current) return prev;
          return {
            ...prev,
            posts: [...prev.posts, ...result.posts],
            hasMore: result.pagination.hasMore,
            nextOffset: result.pagination.nextOffset,
          };
        });
        setStatus("ready");
      })
      .catch((err) => {
        if (dataRef.current.key !== searchKeyRef.current) return;
        setLoadMoreError(err.message || "Failed to load more.");
        setStatus("ready");
      });
  }, []);

  // Auto-load on scroll.
  useEffect(() => {
    if (status !== "ready" || !activeData.hasMore || loadMoreError) {
      return undefined;
    }
    const el = sentinelRef.current;
    if (!el) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: "300px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [status, activeData.hasMore, loadMoreError, loadMore]);

  const users = activeData.users;
  const groups = activeData.groups || [];
  const tags = activeData.tags;
  const posts = activeData.posts;
  const totalCount = users.length + groups.length + tags.length + posts.length;

  const showResults =
    canSearch && (status === "ready" || status === "loadingMore");
  const showInitialLoader = canSearch && status === "loading";
  const showError = canSearch && status === "error";

  return (
    <>
      <Header />
      <main className="container search-results-page">
        <section className="search-results-heading">
          <span className="search-results-kicker">
            {isTagSearch ? (
              <Hash size={15} aria-hidden="true" />
            ) : (
              <Search size={15} aria-hidden="true" />
            )}
            {isTagSearch ? "Tag" : "Explore AnyBlog"}
          </span>
          <h1>{isTagSearch ? `#${tagParam}` : "Search results"}</h1>
          {isTagSearch ? (
            <p>
              Published posts tagged <strong>#{tagParam}</strong>
            </p>
          ) : query ? (
            <p>
              Results for <strong>“{query}”</strong>
            </p>
          ) : null}
        </section>

        {!canSearch && (
          <div className="search-results-state">
            Enter at least 2 characters to search for people, groups, tags and posts.
          </div>
        )}

        {showInitialLoader && (
          <SmartLoader
            variant="search"
            label="Searching people, groups, tags and posts…"
          />
        )}

        {showError && (
          <div className="search-results-state search-results-error">
            <p>{error}</p>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setRetry((value) => value + 1)}
            >
              Try again
            </button>
          </div>
        )}

        {showResults && (
          <>
            {totalCount > 0 && (
              <p className="search-results-count">
                {activeData.hasMore
                  ? `Showing ${totalCount}+ ${
                      totalCount === 1 ? "result" : "results"
                    }`
                  : `${totalCount} ${
                      totalCount === 1 ? "result" : "results"
                    }`}
              </p>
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

            {groups.length > 0 && (
              <section className="search-result-section">
                <h2>Groups</h2>
                <div className="search-group-grid">
                  {groups.map((group) => {
                    const isPrivate = group.privacy === "private";
                    return (
                      <Link
                        key={group.id}
                        className="search-group-card"
                        to={`/groups/${encodeURIComponent(group.slug)}`}
                      >
                        <span className="search-group-cover">
                          {group.coverUrl ? (
                            <img
                              src={getOptimizedImageUrl(group.coverUrl, 320)}
                              alt=""
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <Users size={22} aria-hidden="true" />
                          )}
                        </span>
                        <span className="search-group-copy">
                          <strong>{group.name}</strong>
                          <small>
                            {isPrivate ? (
                              <Lock size={11} aria-hidden="true" />
                            ) : (
                              <Globe2 size={11} aria-hidden="true" />
                            )}
                            {Number(group.memberCount) || 0}{" "}
                            {(Number(group.memberCount) || 0) === 1 ? "member" : "members"} ·{" "}
                            {Number(group.postCount) || 0}{" "}
                            {(Number(group.postCount) || 0) === 1 ? "post" : "posts"}
                          </small>
                          {group.description && (
                            <span className="search-group-description">
                              {group.description}
                            </span>
                          )}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {tags.length > 0 && (
              <section className="search-result-section">
                <h2>Tags</h2>
                <div className="search-tag-list">
                  {tags.map((tag) => (
                    <Link
                      key={tag.name}
                      className="search-tag-chip"
                      to={`/search?tag=${encodeURIComponent(tag.name)}`}
                    >
                      <span>#{tag.name}</span>
                      <small>
                        {tag.count} {tag.count === 1 ? "post" : "posts"}
                      </small>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {posts.length > 0 && (
              <section className="search-result-section">
                <h2>
                  {isTagSearch ? `Posts tagged #${tagParam}` : "Posts"}
                </h2>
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

            {totalCount === 0 && (
              <div className="search-results-state">
                {isTagSearch
                  ? `No published posts use #${tagParam} yet.`
                  : "No people, groups, tags or posts match this search. Try another name or topic."}
              </div>
            )}

            {activeData.hasMore && (
              <div className="search-load-more" ref={sentinelRef}>
                {loadMoreError ? (
                  <div className="search-results-state search-results-error">
                    <p>{loadMoreError}</p>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={loadMore}
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={loadMore}
                    disabled={status === "loadingMore"}
                  >
                    {status === "loadingMore"
                      ? "Loading more…"
                      : "Load more"}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}