import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUp, Pencil } from "lucide-react";

import Header from "../../Components/Header.jsx";
import { userApi } from "../../api/users.js";
import { useAuth } from "../../context/AuthContext.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";

import AdvancedFilters from "./components/AdvancedFilters.jsx";
import BackToTop from "./components/BackToTop.jsx";
import FeedComposer from "./components/FeedComposer.jsx";
import FeedRail from "./components/FeedRail.jsx";
import FeedSidebar from "./components/FeedSidebar.jsx";
import FeedStatus from "./components/FeedStatus.jsx";
import FeedToolbar from "./components/FeedToolbar.jsx";
import FilterBar from "./components/FilterBar.jsx";
import HiddenPanel from "./components/HiddenPanel.jsx";
import PostCard from "./components/PostCard.jsx";
import SavedDrawer from "./components/SavedDrawer.jsx";
import SearchBanner from "./components/SearchBanner.jsx";
import ShortcutsDialog from "./components/ShortcutsDialog.jsx";
import Toast from "./components/Toast.jsx";

import useFeedInsights from "./hooks/useFeedInsights.js";
import useFeedLists from "./hooks/useFeedLists.js";
import useFeedPosts from "./hooks/useFeedPosts.js";
import useFeedPrefs from "./hooks/useFeedPrefs.js";
import useFeedShortcuts from "./hooks/useFeedShortcuts.js";
import useInfiniteScroll from "./hooks/useInfiniteScroll.js";
import usePostsByIds from "./hooks/usePostsByIds.js";
import usePublicGroupPosts from "../Groups/hooks/usePublicGroupPosts.js";
import useToast from "./hooks/useToast.js";
import useVisiblePosts from "./hooks/useVisiblePosts.js";

import { FEED_LINK_STATE, PAGE_SIZE } from "./constants.js";
import {
  authorKey,
  authorName,
  getAbsolutePostUrl,
  getPublicPostUrl,
  getPublicProfileUrl,
  getRawTimestamp,
  getTimestamp,
  hasCoverPhoto,
} from "./utils.js";

import "../Groups/Groups.css";
import "./Feed.css";

const EditPostModal = lazy(
  () => import("../Dashboard/Components/EditPostModal.jsx")
);

const GroupPostCard = lazy(() =>
  import("../Groups/components/GroupPostCard.jsx")
);

// "for you" is included so URL deeplinks work.
const VALID_SORTS = ["hot", "new", "top", "rising", "best", "for you"];

// Survives Feed unmounts so returning from a post keeps the same view.
const feedViewMemory = { filter: "all", activeTag: "" };
const EMPTY_IDS = [];
const noop = () => {};

export default function Feed() {
  const { account, token } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = (searchParams.get("q") || "").trim();
  const urlTag = (searchParams.get("tag") || "").trim();
  const sortParam = searchParams.get("sort");
  const urlSort = VALID_SORTS.includes(sortParam) ? sortParam : null;

  /* ---------- state ---------- */
  const [filter, setFilter] = useState(feedViewMemory.filter);
  const [activeTagState, setActiveTagState] = useState(
    () => urlTag || feedViewMemory.activeTag
  );
  const activeTag = urlTag || activeTagState;
  const [activeId, setActiveId] = useState(null);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [editingPostId, setEditingPostId] = useState(null);

  const setActiveTag = useCallback(
    (tag) => {
      const next = String(tag || "").trim();
      setActiveTagState(next);
      feedViewMemory.activeTag = next;
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next) params.set("tag", next);
          else params.delete("tag");
          return params;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  useEffect(() => {
    feedViewMemory.filter = filter;
    feedViewMemory.activeTag = activeTag;
  }, [filter, activeTag]);

  usePageMeta({
    title: searchQuery
      ? `Search results for “${searchQuery}”`
      : activeTag
        ? `#${activeTag} stories`
        : "anyBlog: write, publish, and share your stories",
    description: searchQuery
      ? `Stories matching “${searchQuery}” on anyBlog.`
      : activeTag
        ? `Browse stories tagged #${activeTag} on anyBlog.`
        : undefined,
    path: "/",
    noindex: Boolean(searchQuery),
  });

  /* ---------- hooks ---------- */
  const { toast, showToast, dismissToast } = useToast();
  const prefs = useFeedPrefs();
  const sortBy = urlSort || prefs.sortBy;
  const lists = useFeedLists({ showToast });

  const followingOnly = filter === "following";
  const myTagsOnly = filter === "mytags";
  const mainFeed = useFeedPosts({
    token,
    sortBy,
    range: prefs.range,
    searchQuery,
    tag: activeTag,
    followedTags: lists.followedTags,
    filterTags: myTagsOnly ? lists.followedTags : EMPTY_IDS,
    following: followingOnly,
    enabled: !["saved", "read", "hidden"].includes(filter),
  });

  const savedPostsState = usePostsByIds(lists.savedIds, token);
  const readPostsState = usePostsByIds(
    filter === "read" ? lists.readIds : EMPTY_IDS,
    token
  );
  const hiddenPostsState = usePostsByIds(
    filter === "hidden" ? lists.hiddenIds : EMPTY_IDS,
    token
  );

  const usingSaved = filter === "saved";
  const usingRead = filter === "read";
  const usingHidden = filter === "hidden";
  const specialFilter = usingSaved || usingRead || usingHidden;
  const activeSource = usingSaved
    ? savedPostsState
    : usingRead
      ? readPostsState
      : usingHidden
        ? hiddenPostsState
        : mainFeed;
  const posts = activeSource.posts;
  const loading = activeSource.loading;
  const error = activeSource.error;
  const hasMore = specialFilter ? false : mainFeed.hasMore;
  const loadingMore = specialFilter ? false : mainFeed.loadingMore;
  const loadMore = specialFilter ? noop : mainFeed.loadMore;
  const reload = activeSource.reload;
  //

  // Public group posts join the chronological home feed so ranked sorts
  // (For you, Hot, Rising, Top, Best) keep their server-side ordering.
  const groupFeedEnabled =
    filter === "all" &&
    sortBy === "new" &&
    !searchQuery &&
    !activeTag &&
    !specialFilter;
  const publicGroupFeed = usePublicGroupPosts({
    token,
    enabled: groupFeedEnabled,
  });

  const insights = useFeedInsights({
    posts,
    savedPosts: savedPostsState.posts,
    isHiddenPost: lists.isHiddenPost,
    savedSet: lists.savedSet,
  });

  const visiblePosts = useVisiblePosts({
    posts,
    searchQuery,
    sortBy,
    range: prefs.range,
    filter,
    activeTag,
    language: prefs.language,
    minRead: prefs.minRead,
    hideRead: prefs.hideRead,
    onlyCovers: prefs.onlyCovers,
    isHiddenPost: lists.isHiddenPost,
    savedSet: lists.savedSet,
    readSet: lists.readSet,
    followedTagSet: lists.followedTagSet,
    serverSearch: Boolean(searchQuery) && !specialFilter,
    serverSorted: !specialFilter,
    serverFilterTags: myTagsOnly && !specialFilter,
  });

  const { sentinelRef } = useInfiniteScroll({
    hasMore,
    pageKey: `${posts.length}:${mainFeed.nextCursor}`,
    loading:
      loading ||
      loadingMore ||
      mainFeed.refreshing ||
      Boolean(mainFeed.loadMoreError),
    onLoadMore: loadMore,
  });

  const shownPosts = visiblePosts;

  // Public group posts are presented as regular feed cards inside the main
  // list, ordered together with stories by publish time.
  const groupPosts = useMemo(
    () => (groupFeedEnabled ? publicGroupFeed.posts : []),
    [groupFeedEnabled, publicGroupFeed.posts]
  );
  const feedItems = useMemo(() => {
    const regular = shownPosts.map((post) => ({
      kind: "post",
      key: `post-${post.id}`,
      post,
      timestamp: getTimestamp(getRawTimestamp(post)),
    }));
    if (groupPosts.length === 0) return regular;
    const groups = groupPosts.map((post) => ({
      kind: "group",
      key: `group-${post.id}`,
      post,
      timestamp: getTimestamp(getRawTimestamp(post)),
    }));
    return [...regular, ...groups].sort((a, b) => b.timestamp - a.timestamp);
  }, [shownPosts, groupPosts]);

  /* ---------- handlers ---------- */
  const needAuth = useCallback(
    () => navigate("/signin", { state: { from: "/" } }),
    [navigate]
  );

  const clearSearch = () => navigate("/");

  const openFindBlood = () => navigate("/findblood");

  const selectFeedSort = useCallback(
    (value) => {
      if (!VALID_SORTS.includes(value)) return;
      setFilter("all");
      setActiveTagState("");
      feedViewMemory.activeTag = "";
      prefs.setSortBy(value);
      navigate(`/?sort=${encodeURIComponent(value)}`, { replace: true });
    },
    [navigate, prefs]
  );

  const copyLink = useCallback(
    async (post) => {
      const url = getAbsolutePostUrl(post);
      if (!url) {
        showToast("This story does not have a valid URL yet.");
        return;
      }

      try {
        await navigator.clipboard.writeText(url);
        showToast("Link copied");
      } catch {
        showToast("Couldn't copy this link");
      }
    },
    [showToast]
  );

  const sharePost = useCallback(
    async (post) => {
      const url = getAbsolutePostUrl(post);
      if (!url) {
        showToast("This story does not have a valid URL yet.");
        return;
      }

      try {
        if (navigator.share) {
          await navigator.share({
            title: post.title || "anyBlog story",
            url,
          });
          return;
        }

        await navigator.clipboard.writeText(url);
        showToast("Link copied");
      } catch {
        showToast("Couldn't share this link");
      }
    },
    [showToast]
  );

  const surpriseMe = () => {
    const pool = insights.openPosts;
    if (!pool.length) return;

    const pick = pool[Math.floor(Math.random() * pool.length)];
    const url = getPublicPostUrl(pick);

    if (!url) {
      showToast("This story does not have a valid URL yet.");
      return;
    }

    lists.markRead(pick.id);
    navigate(url, { state: FEED_LINK_STATE });
  };

  const handleUnhideAll = () => {
    lists.unhideAll();
    setFilter("all");
  };

  const blockAuthor = useCallback(
    async (post) => {
      if (!account || !token) {
        needAuth();
        return;
      }

      const authorId = post?.author?.id;
      if (!authorId) {
        showToast("Couldn't block this writer.");
        return;
      }

      const name = authorName(post);

      try {
        await userApi.block(authorId, token);
        showToast(`Blocked ${name}. You can unblock them in Settings.`);
        reload();
      } catch (error) {
        showToast(error?.message || "Couldn't block this writer. Try again.");
      }
    },
    [account, token, needAuth, reload, showToast]
  );

  const canEditPost = useCallback(
    (post) => {
      if (!account || !token || !post?.author) return false;
      if (post.group?.slug || post.groupSlug) return false;
      if (
        account.id &&
        post.author.id &&
        String(account.id) === String(post.author.id)
      ) {
        return true;
      }
      return Boolean(
        account.username &&
          post.author.username &&
          account.username.trim().toLowerCase() ===
            post.author.username.trim().toLowerCase()
      );
    },
    [account, token]
  );

  const markShownRead = () =>
    lists.markManyRead(shownPosts.map((post) => post.id));

  const closeDialogs = useCallback(() => {
    setShowSavedDrawer(false);
    setShowShortcuts(false);
  }, []);

  const toggleShortcuts = useCallback(
    () => setShowShortcuts((value) => !value),
    []
  );

  useFeedShortcuts({
    shownPosts,
    activeId,
    setActiveId,
    filter,
    dialogsOpen: showSavedDrawer || showShortcuts,
    closeDialogs,
    toggleShortcuts,
    onRefresh: reload,
    setSortBy: selectFeedSort,
    navigate,
    toggleSaved: lists.toggleSaved,
    hidePost: lists.hidePost,
    unhidePost: lists.unhidePost,
    mutedSet: lists.mutedSet,
    unmuteAuthor: lists.unmuteAuthor,
    markRead: lists.markRead,
  });

  /* ---------- labels ---------- */
  const filters = [
    { value: "all", label: "All" },
    ...(account ? [{ value: "following", label: "Following" }] : []),
    ...(lists.followedTags.length
      ? [{ value: "mytags", label: "My tags" }]
      : []),
    {
      value: "saved",
      label: `Reading list${
        lists.savedIds.length ? ` (${lists.savedIds.length})` : ""
      }`,
    },
    ...(lists.readIds.length
      ? [{ value: "read", label: `Marked read (${lists.readIds.length})` }]
      : []),
    ...(lists.hiddenCount
      ? [{ value: "hidden", label: `Hidden (${lists.hiddenCount})` }]
      : []),
  ];

  const mutedAuthorProfiles = Object.fromEntries(
    posts
      .map((post) => [authorKey(post), getPublicProfileUrl(post.author)])
      .filter(([key, url]) => key && url)
  );

  const emptyMessage =
    {
      saved: "Your reading list is empty. Save stories to read them later.",
      following: "No stories from people you follow yet.",
      mytags: "No stories with the tags you follow yet.",
      hidden: "No hidden stories here. Muted writers are listed above.",
      read: "No marked-read stories yet. Read a story and it'll appear here.",
    }[filter] || "No stories match your filters. Try another keyword or tag.";

  const hasFeedFilters =
    specialFilter ||
    filter !== "all" ||
    Boolean(searchQuery) ||
    Boolean(activeTag) ||
    Boolean(prefs.language) ||
    Boolean(prefs.minRead) ||
    prefs.hideRead ||
    prefs.onlyCovers;

  // Uses the sort actually on screen (URL sort wins over the saved preference).
  const featuredId =
    sortBy === "hot" &&
    filter === "all" &&
    !searchQuery &&
    !activeTag &&
    prefs.view === "card"
      ? String(shownPosts.find((post) => hasCoverPhoto(post))?.id ?? "")
      : "";

  /* ---------- render ---------- */
  return (
    <>
      <Header hideOnScroll />

      <div className="feed-layout">
        <FeedSidebar
          account={account}
          streak={lists.streak}
          filter={filter}
          onFilterChange={setFilter}
          savedCount={lists.savedIds.length}
          followingCount={insights.followingCount}
          followedTags={lists.followedTags}
          readCount={lists.readIds.length}
          hiddenCount={lists.hiddenCount}
          popularTags={insights.popularTags}
          activeTag={activeTag}
          onTagChange={setActiveTag}
        />

        <main className="feed-main">
          <div className="page-head">
            <div className="page-head-row">
              <div className="feed-page-title">
                <h1>{searchQuery ? "Search stories" : ""}</h1>
                <p className="muted">
                  {searchQuery
                    ? "Stories matching your search across the community."
                    : ""}
                </p>
              </div>
            </div>
          </div>

          <FeedComposer account={account} />

          <FeedToolbar
            sortBy={sortBy}
            onSortChange={selectFeedSort}
            loading={loading || (!specialFilter && mainFeed.refreshing)}
            onRefresh={reload}
            view={prefs.view}
            onViewChange={prefs.setView}
            onSurprise={surpriseMe}
            onFindBlood={openFindBlood}
            showAdvanced={showAdvanced}
            onToggleAdvanced={() => setShowAdvanced((value) => !value)}
            onShowShortcuts={() => setShowShortcuts(true)}
          />

          {showAdvanced && (
            <AdvancedFilters
              language={prefs.language}
              onLanguageChange={prefs.setLanguage}
              minRead={prefs.minRead}
              onMinReadChange={prefs.setMinRead}
              hideRead={prefs.hideRead}
              onHideReadChange={prefs.setHideRead}
              onlyCovers={prefs.onlyCovers}
              onOnlyCoversChange={prefs.setOnlyCovers}
              onReset={prefs.resetAdvanced}
            />
          )}

          <FilterBar
            filters={filters}
            filter={filter}
            onFilterChange={setFilter}
            canMarkRead={shownPosts.length > 0 && filter !== "read"}
            onMarkAllRead={markShownRead}
            showRange={sortBy === "top" || sortBy === "best"}
            range={prefs.range}
            onRangeChange={prefs.setRange}
            showTagChips={filter !== "hidden"}
            popularTags={insights.popularTags}
            activeTag={activeTag}
            onTagChange={setActiveTag}
          />

          {(searchQuery || activeTag) && (
            <SearchBanner
              searchQuery={searchQuery}
              activeTag={activeTag}
              resultCount={visiblePosts.length}
              isFollowingTag={lists.followedTagSet.has(activeTag)}
              onToggleFollowTag={() => lists.toggleFollowTag(activeTag)}
              onClear={() => {
                setActiveTag("");
                if (searchQuery) clearSearch();
              }}
            />
          )}

          {filter === "hidden" && (
            <HiddenPanel
              hiddenCount={lists.hiddenCount}
              mutedAuthors={lists.mutedAuthors}
              authorProfileUrls={mutedAuthorProfiles}
              onUnhideAll={handleUnhideAll}
              onUnmute={lists.unmuteAuthor}
            />
          )}

          {!specialFilter && mainFeed.pending?.count > 0 && (
            <div className="feed-pending-wrap">
              <button
                type="button"
                className="feed-pending-btn"
                onClick={() => {
                  mainFeed.applyPending();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <ArrowUp size={14} aria-hidden="true" />
                <span>
                  Show {mainFeed.pending.count} new{" "}
                  {mainFeed.pending.count === 1 ? "story" : "stories"}
                </span>
              </button>
            </div>
          )}

          <FeedStatus
            loading={loading}
            error={error}
            totalPosts={posts.length + groupPosts.length}
            resultCount={feedItems.length}
            emptyMessage={emptyMessage}
            showReviewHidden={filter !== "hidden"}
            hiddenCount={lists.hiddenCount}
            onRetry={reload}
            onReviewHidden={() => setFilter("hidden")}
            isFiltered={hasFeedFilters}
            hasMore={hasMore}
          />

          {groupFeedEnabled && publicGroupFeed.error && (
            <div className="feed-group-posts-error">
              <p className="muted" role="status">
                {publicGroupFeed.error}
              </p>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={publicGroupFeed.reload}
              >
                Try again
              </button>
            </div>
          )}

          <div
            className={`feed-list ${
              prefs.view === "compact" ? "compact" : ""
            }`}
          >
            {feedItems.map((item) => {
              if (item.kind === "group") {
                const post = item.post;
                return (
                  <Suspense key={item.key} fallback={null}>
                    <GroupPostCard
                      post={post}
                      slug={post.group?.slug}
                      account={account}
                      token={token}
                      onDelete={publicGroupFeed.deletePost}
                      onReactionChange={publicGroupFeed.updateReaction}
                      onVoteChange={publicGroupFeed.updateVote}
                      onPostUpdated={publicGroupFeed.updatePost}
                    />
                  </Suspense>
                );
              }

              const post = item.post;
              const id = String(post.id);

              return (
                <PostCard
                  key={item.key}
                  post={post}
                  account={account}
                  token={token}
                  searchQuery={searchQuery}
                  isActive={activeId === id}
                  isRead={lists.readSet.has(id)}
                  isSaved={lists.savedSet.has(id)}
                  isHidden={lists.hiddenSet.has(id)}
                  isMuted={
                    authorKey(post) !== "" &&
                    lists.mutedSet.has(authorKey(post))
                  }
                  featured={featuredId === id}
                  onSelect={setActiveId}
                  onNeedAuth={needAuth}
                  onMarkRead={lists.markRead}
                  onToggleSaved={lists.toggleSaved}
                  onHide={lists.hidePost}
                  onUnhide={lists.unhidePost}
                  onMute={lists.muteAuthor}
                  onUnmute={lists.unmuteAuthor}
                  onCopyLink={copyLink}
                  onShare={sharePost}
                  onBlock={blockAuthor}
                  onTagClick={setActiveTag}
                  onFollowingChange={reload}
                  extraActions={
                    canEditPost(post) ? (
                      <button
                        type="button"
                        className="post-action"
                        onClick={() => setEditingPostId(post.id)}
                        aria-label="Edit post"
                        title="Edit post"
                      >
                        <Pencil />
                      </button>
                    ) : null
                  }
                />
              );
            })}
          </div>

          {hasMore && (
            <div ref={sentinelRef} className="load-more">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={loadMore}
                disabled={loading || loadingMore || mainFeed.refreshing}
              >
                {loadingMore ? "Loading more stories…" : "Load more stories"}
              </button>
              {!specialFilter && mainFeed.loadMoreError && (
                <p className="muted end-note" role="status">
                  {mainFeed.loadMoreError}
                </p>
              )}
            </div>
          )}

          {groupFeedEnabled && publicGroupFeed.hasMore && (
            <div className="feed-group-posts-more">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={publicGroupFeed.loadMore}
                disabled={publicGroupFeed.loadingMore}
              >
                {publicGroupFeed.loadingMore
                  ? "Loading more…"
                  : "Load more group posts"}
              </button>
            </div>
          )}

          {!hasMore &&
            !publicGroupFeed.hasMore &&
            feedItems.length > PAGE_SIZE && (
              <p className="muted end-note">You're all caught up.</p>
            )}
        </main>

        <FeedRail
          trendingPosts={insights.trendingPosts}
          risingPosts={insights.risingPosts}
          discussions={insights.discussions}
          savedCount={lists.savedIds.length}
          onOpenSaved={() => setShowSavedDrawer(true)}
          onSelectSort={selectFeedSort}
        />
      </div>

      <Toast toast={toast} onDismiss={dismissToast} />
      <BackToTop />

      <SavedDrawer
        open={showSavedDrawer}
        posts={insights.readingListPosts}
        onClose={() => setShowSavedDrawer(false)}
        onRemove={lists.toggleSaved}
        onClear={lists.clearReadingList}
      />

      <ShortcutsDialog
        open={showShortcuts}
        onClose={() => setShowShortcuts(false)}
      />

      {editingPostId && token && (
        <Suspense fallback={null}>
          <EditPostModal
            postId={editingPostId}
            token={token}
            account={account}
            onClose={() => setEditingPostId(null)}
            onSaved={() => {
              setEditingPostId(null);
              showToast("Post updated.");
              reload();
            }}
          />
        </Suspense>
      )}
    </>
  );
}