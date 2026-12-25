import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FileText, Hash, Search, UserRound, Users } from "lucide-react";
import { searchApi } from "../api/search.js";
import { buildProfilePath } from "../api/postUrl.js";
import { useAuth } from "../context/AuthContext.jsx";
import { getAvatarUrl as avatarUrl } from "../utils/avatar.js";
import "./GlobalSearch.css";

const EMPTY_RESULTS = { users: [], groups: [], posts: [], tags: [] };

const getSearchHref = (query) => `/search?q=${encodeURIComponent(query)}`;
const getTagHref = (name) => `/search?tag=${encodeURIComponent(name)}`;
const getPostHref = (post) =>
  `/${encodeURIComponent(post.author.username)}/post/${encodeURIComponent(
    post.slug
  )}`;
const getGroupHref = (group) => `/groups/${encodeURIComponent(group.slug)}`;

export default function GlobalSearch({
  autoFocus = false,
  onClose,
  onOpen,
}) {
  const { token } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const currentQuery = new URLSearchParams(location.search).get("q") || "";
  const [queryDraft, setQueryDraft] = useState({
    locationKey: location.key,
    value: currentQuery,
  });
  const [focused, setFocused] = useState(false);
  const [resultsState, setResultsState] = useState(null);
  const [errorState, setErrorState] = useState(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [retry, setRetry] = useState(0);
  const query =
    queryDraft.locationKey === location.key
      ? queryDraft.value
      : currentQuery;
  const normalizedQuery = query.trim();
  const searchEnabled = focused && normalizedQuery.length >= 2;
  const results =
    resultsState?.query === normalizedQuery ? resultsState.data : null;
  const error =
    errorState?.query === normalizedQuery ? errorState.message : "";
  const { users: people, groups, posts, tags } = results || EMPTY_RESULTS;

  // Keyboard order matches the visual order: People, Groups, Tags, Posts.
  const options = useMemo(
    () => [
      ...people.map((user) => ({
        id: `user-${user.id}`,
        href: `/user/${encodeURIComponent(user.username)}`,
      })),
      ...groups.map((group) => ({
        id: `group-${group.id}`,
        href: getGroupHref(group),
      })),
      ...tags.map((tag) => ({
        id: `tag-${tag.name}`,
        href: getTagHref(tag.name),
      })),
      ...posts.map((post) => ({
        id: `post-${post.id}`,
        href: getPostHref(post),
      })),
    ],
    [people, groups, tags, posts]
  );
  const isLoading =
    searchEnabled &&
    !results &&
    !error &&
    resultsState?.query !== normalizedQuery;

  useEffect(() => {
    if (!searchEnabled) return undefined;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await searchApi.search(normalizedQuery, {
          signal: controller.signal,
          token,
        });
        setResultsState({
          query: normalizedQuery,
          data: {
            users: Array.isArray(data?.users) ? data.users : [],
            groups: Array.isArray(data?.groups) ? data.groups : [],
            posts: Array.isArray(data?.posts) ? data.posts : [],
            tags: Array.isArray(data?.tags) ? data.tags : [],
          },
        });
        setErrorState(null);
      } catch (requestError) {
        if (controller.signal.aborted) return;
        setErrorState({
          query: normalizedQuery,
          message: requestError.message || "Search is unavailable.",
        });
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [normalizedQuery, retry, searchEnabled, token]);

  useEffect(() => {
    if (!focused) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setFocused(false);
        onClose?.();
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [focused, onClose]);

  useEffect(() => {
    const onShortcut = (event) => {
      if (
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      const isEditing =
        typeof HTMLElement !== "undefined" &&
        target instanceof HTMLElement &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
          target.isContentEditable);

      if (isEditing) return;
      event.preventDefault();
      if (autoFocus) {
        inputRef.current?.focus();
      } else {
        onOpen?.();
        window.setTimeout(() => inputRef.current?.focus(), 0);
      }
    };

    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [autoFocus, onOpen]);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const submitSearch = (event) => {
    event.preventDefault();
    if (activeIndex >= 0 && options[activeIndex]) {
      navigate(options[activeIndex].href);
    } else if (normalizedQuery) {
      navigate(getSearchHref(normalizedQuery));
    }
    setFocused(false);
    onClose?.();
  };

  const clearSearch = () => {
    setQueryDraft({ locationKey: location.key, value: "" });
    setActiveIndex(-1);
    setFocused(false);
    const searchParams = new URLSearchParams(location.search);
    if (searchParams.has("q")) {
      searchParams.delete("q");
      navigate(
        {
          pathname: location.pathname,
          search: searchParams.toString() ? `?${searchParams}` : "",
          hash: location.hash,
        },
        { replace: true }
      );
    }
    onClose?.();
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      setFocused(false);
      inputRef.current?.blur();
      onClose?.();
      return;
    }

    if (!options.length) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) =>
        index <= 0 ? options.length - 1 : index - 1
      );
    }
  };

  const retrySearch = () => {
    setErrorState(null);
    setRetry((value) => value + 1);
  };

  const selectSuggestion = () => {
    setFocused(false);
    onClose?.();
  };

  const listOpen = searchEnabled;
  const showEmpty = !isLoading && !error && results && options.length === 0;

  return (
    <div
      className="search"
      ref={rootRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false);
          onClose?.();
        }
      }}
    >
      <form className="search-form" role="search" onSubmit={submitSearch}>
        <Search className="search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          className="search-input"
          type="search"
          value={query}
          maxLength={100}
          autoComplete="off"
          onFocus={() => setFocused(true)}
          onChange={(event) => {
            setQueryDraft({
              locationKey: location.key,
              value: event.target.value,
            });
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search posts, groups, tags and people"
          aria-label="Search posts, groups, tags and people"
          aria-keyshortcuts="/"
          aria-autocomplete="list"
          aria-expanded={listOpen}
          aria-controls="global-search-suggestions"
          aria-activedescendant={
            activeIndex >= 0 ? `global-search-option-${activeIndex}` : undefined
          }
        />
        {query ? (
          <button
            className="search-clear"
            type="button"
            onClick={clearSearch}
            aria-label="Clear search"
            title="Clear search"
          >
            ×
          </button>
        ) : (
          <kbd className="search-kbd" aria-hidden="true">
            /
          </kbd>
        )}
      </form>

      {listOpen && (
        <div
          className="search-suggestions"
          id="global-search-suggestions"
          role="listbox"
          aria-label="Search suggestions"
        >
          {isLoading && (
            <p className="search-suggestion-state">Searching…</p>
          )}

          {error && (
            <div className="search-suggestion-state search-suggestion-error">
              <span>{error}</span>
              <button type="button" onClick={retrySearch}>
                Try again
              </button>
            </div>
          )}

          {people.length > 0 && (
            <section className="search-suggestion-group" aria-label="People">
              <h3>People</h3>
              {people.map((user) => {
                const index = options.findIndex(
                  (option) => option.id === `user-${user.id}`
                );
                return (
                  <Link
                    key={user.id}
                    id={`global-search-option-${index}`}
                    role="option"
                    aria-selected={activeIndex === index}
                    className={`search-suggestion ${
                      activeIndex === index ? "is-active" : ""
                    }`}
                    to={`/user/${encodeURIComponent(user.username)}`}
                    onClick={selectSuggestion}
                  >
                    <img src={avatarUrl(user)} alt="" loading="lazy" decoding="async" />
                    <span className="search-suggestion-copy">
                      <strong>{user.displayName || user.username}</strong>
                      <span>@{user.username}</span>
                    </span>
                    <UserRound aria-hidden="true" />
                  </Link>
                );
              })}
            </section>
          )}

          {groups.length > 0 && (
            <section className="search-suggestion-group" aria-label="Groups">
              <h3>Groups</h3>
              {groups.map((group) => {
                const index = options.findIndex(
                  (option) => option.id === `group-${group.id}`
                );
                return (
                  <Link
                    key={group.id}
                    id={`global-search-option-${index}`}
                    role="option"
                    aria-selected={activeIndex === index}
                    className={`search-suggestion ${
                      activeIndex === index ? "is-active" : ""
                    }`}
                    to={getGroupHref(group)}
                    onClick={selectSuggestion}
                  >
                    <span className="search-suggestion-file">
                      <Users aria-hidden="true" />
                    </span>
                    <span className="search-suggestion-copy">
                      <strong>{group.name}</strong>
                      <span>
                        {group.privacy === "private" ? "Private" : "Public"}
                        {" · "}
                        {Number(group.memberCount) || 0}{" "}
                        {(Number(group.memberCount) || 0) === 1
                          ? "member"
                          : "members"}
                        {" · "}
                        {Number(group.postCount) || 0}{" "}
                        {(Number(group.postCount) || 0) === 1 ? "post" : "posts"}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </section>
          )}

          {tags.length > 0 && (
            <section className="search-suggestion-group" aria-label="Tags">
              <h3>Tags</h3>
              {tags.map((tag) => {
                const index = options.findIndex(
                  (option) => option.id === `tag-${tag.name}`
                );
                return (
                  <Link
                    key={tag.name}
                    id={`global-search-option-${index}`}
                    role="option"
                    aria-selected={activeIndex === index}
                    className={`search-suggestion ${
                      activeIndex === index ? "is-active" : ""
                    }`}
                    to={getTagHref(tag.name)}
                    onClick={selectSuggestion}
                  >
                    <span className="search-suggestion-file">
                      <Hash aria-hidden="true" />
                    </span>
                    <span className="search-suggestion-copy">
                      <strong>#{tag.name}</strong>
                      <span>
                        {tag.count} {tag.count === 1 ? "post" : "posts"}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </section>
          )}

          {posts.length > 0 && (
            <section className="search-suggestion-group" aria-label="Posts">
              <h3>Posts</h3>
              {posts.map((post) => {
                const index = options.findIndex(
                  (option) => option.id === `post-${post.id}`
                );
                const authorProfileHref = buildProfilePath(
                  post.author?.username
                );
                const authorName =
                  post.author.displayName || post.author.username;

                return (
                  <div
                    key={post.id}
                    id={`global-search-option-${index}`}
                    role="option"
                    aria-selected={activeIndex === index}
                    className={`search-suggestion search-suggestion-post ${
                      activeIndex === index ? "is-active" : ""
                    }`}
                  >
                    <Link
                      to={getPostHref(post)}
                      className="search-suggestion-post-main"
                      onClick={selectSuggestion}
                    >
                      <span className="search-suggestion-file">
                        <FileText aria-hidden="true" />
                      </span>
                      <span className="search-suggestion-copy">
                        <strong>{post.title || "Untitled story"}</strong>
                      </span>
                      <span
                        className="search-suggestion-arrow"
                        aria-hidden="true"
                      >
                        ↗
                      </span>
                    </Link>
                    {authorProfileHref ? (
                      <Link
                        to={authorProfileHref}
                        className="search-suggestion-post-author"
                        onClick={selectSuggestion}
                      >
                        By {authorName}
                      </Link>
                    ) : (
                      <span className="search-suggestion-post-author">
                        By {authorName}
                      </span>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {showEmpty && (
            <p className="search-suggestion-state">
              No matching people, groups, tags or posts.
            </p>
          )}

          {results && options.length > 0 && (
            <Link
              className="search-see-all"
              to={getSearchHref(normalizedQuery)}
              onClick={selectSuggestion}
            >
              See all results for “{normalizedQuery}”
            </Link>
          )}
        </div>
      )}
    </div>
  );
}