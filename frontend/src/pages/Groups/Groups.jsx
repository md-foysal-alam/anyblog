import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Plus, Search, Users, X } from "lucide-react";
import Header from "../../Components/Header.jsx";
import { groupsApi } from "../../api/groups.js";
import { useAuth } from "../../context/AuthContext.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import { getAvatarUrl } from "../../utils/avatar.js";
import GroupCard from "./components/GroupCard.jsx";
import GroupFormModal from "./components/GroupFormModal.jsx";
import GroupPostCard from "./components/GroupPostCard.jsx";
import { clearPageCache, getPageCache, setPageCache } from "../../utils/pageCache.js";
import usePublicGroupPosts, {
  notifyGroupFeedChanged,
} from "./hooks/usePublicGroupPosts.js";
import {
  formatRelativeTime,
  getGroupCoverUrl,
  GROUP_CATEGORIES,
  GROUP_CATEGORY_LABEL,
  GROUP_SORT_OPTIONS,
} from "./utils.js";
import "./Groups.css";

const PAGE_SIZE = 12;
const DISCOVER_FEED_PAGE_SIZE = 8;

// Survives route unmounts so going back restores the same tab and filters.
const groupsViewMemory = {
  tab: "discover",
  discoverView: "feed",
  queryInput: "",
  category: "all",
  sort: "recent",
};

export default function Groups() {
  usePageMeta({
    title: "Groups",
    description:
      "Discover and join communities on anyBlog. Create a public or private group, share posts, and connect with people who care about the same things.",
    path: "/groups",
  });

  const { account, token } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState(groupsViewMemory.tab);
  const [discoverView, setDiscoverView] = useState(groupsViewMemory.discoverView);
  const [queryInput, setQueryInput] = useState(groupsViewMemory.queryInput);
  const [query, setQuery] = useState(groupsViewMemory.queryInput.trim());
  const [category, setCategory] = useState(groupsViewMemory.category);
  const [sort, setSort] = useState(groupsViewMemory.sort);
  const listCacheKey =
    tab === "invites"
      ? ""
      : `groups:list:${tab}:${query}:${category}:${sort}:${token || "guest"}`;
  const initialCache = listCacheKey ? getPageCache(listCacheKey) : null;
  const [groups, setGroups] = useState(() => initialCache?.groups ?? []);
  const [status, setStatus] = useState(() =>
    tab === "invites" || initialCache ? "ready" : "loading"
  );
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(() => initialCache?.hasMore ?? false);
  const [nextOffset, setNextOffset] = useState(
    () => initialCache?.nextOffset ?? 0
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [paidCreateOpen, setPaidCreateOpen] = useState(false);
  const [paidDraft, setPaidDraft] = useState({ name: "", description: "", tagline: "", priceBdt: "" });
  const [paidCreateError, setPaidCreateError] = useState("");
  const [paidCreateBusy, setPaidCreateBusy] = useState(false);

  const [invites, setInvites] = useState([]);
  const [invitesLoading, setInvitesLoading] = useState(false);
  const [inviteBusyId, setInviteBusyId] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteNotice, setInviteNotice] = useState("");

  useEffect(() => {
    groupsViewMemory.tab = tab;
  }, [tab]);

  useEffect(() => {
    groupsViewMemory.discoverView = discoverView;
  }, [discoverView]);

  useEffect(() => {
    groupsViewMemory.queryInput = queryInput;
  }, [queryInput]);

  useEffect(() => {
    groupsViewMemory.category = category;
  }, [category]);

  useEffect(() => {
    groupsViewMemory.sort = sort;
  }, [sort]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(queryInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  const discoverFeed = usePublicGroupPosts({
    token,
    enabled: tab === "discover" && discoverView === "feed",
    pageSize: DISCOVER_FEED_PAGE_SIZE,
  });

  const loadInvites = useCallback(async (signal) => {
    if (!token) {
      setInvites([]);
      return;
    }
    setInvitesLoading(true);
    setInviteError("");
    try {
      const res = await groupsApi.invites(token, signal);
      if (signal?.aborted) return;
      const data = res?.data ?? res;
      setInvites(Array.isArray(data?.invites) ? data.invites : []);
    } catch (err) {
      if (signal?.aborted || err?.name === "AbortError") return;
      setInviteError(err?.message || "Couldn't load invitations.");
    } finally {
      if (!signal?.aborted) setInvitesLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) loadInvites(controller.signal);
    });
    return () => controller.abort();
  }, [loadInvites, reloadKey]);

  useEffect(() => {
    if (tab === "invites") return undefined;
    if (tab === "mine" && !token) {
      let active = true;
      Promise.resolve().then(() => {
        if (!active) return;
        setGroups([]);
        setHasMore(false);
        setError("");
        setStatus("ready");
      });
      return () => {
        active = false;
      };
    }

    const controller = new AbortController();
    const cachedNow = getPageCache(listCacheKey);
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      if (cachedNow) {
        setGroups(Array.isArray(cachedNow.groups) ? cachedNow.groups : []);
        setHasMore(Boolean(cachedNow.hasMore));
        setNextOffset(Number(cachedNow.nextOffset) || 0);
        setStatus("ready");
      } else {
        setStatus("loading");
      }
      setError("");
    });

    groupsApi
      .list({
        q: query,
        scope: tab === "mine" ? "mine" : "all",
        category,
        sort,
        limit: PAGE_SIZE,
        offset: 0,
        token,
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        const data = res?.data ?? res;
        const nextGroups = Array.isArray(data?.groups) ? data.groups : [];
        const nextHasMore = Boolean(data?.hasMore);
        const nextOffsetValue = Number(data?.nextOffset) || 0;
        setGroups(nextGroups);
        setHasMore(nextHasMore);
        setNextOffset(nextOffsetValue);
        setStatus("ready");
        setPageCache(listCacheKey, {
          groups: nextGroups,
          hasMore: nextHasMore,
          nextOffset: nextOffsetValue,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        if (!cachedNow) {
          setError(err?.message || "Couldn't load groups. Please try again.");
          setStatus("error");
        }
      });

    return () => controller.abort();
  }, [tab, query, category, sort, token, reloadKey, listCacheKey]);

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const res = await groupsApi.list({
        q: query,
        scope: tab === "mine" ? "mine" : "all",
        category,
        sort,
        limit: PAGE_SIZE,
        offset: nextOffset,
        token,
      });
      const data = res?.data ?? res;
      const moreGroups = Array.isArray(data?.groups) ? data.groups : [];
      const nextHasMore = Boolean(data?.hasMore);
      const nextOffsetValue = Number(data?.nextOffset) || 0;
      setGroups((current) => {
        const nextGroups = [...current, ...moreGroups];
        setPageCache(listCacheKey, {
          groups: nextGroups,
          hasMore: nextHasMore,
          nextOffset: nextOffsetValue,
        });
        return nextGroups;
      });
      setHasMore(nextHasMore);
      setNextOffset(nextOffsetValue);
    } catch (err) {
      setError(err?.message || "Couldn't load more groups.");
    } finally {
      setLoadingMore(false);
    }
  };

  const openCreate = () => {
    if (!account || !token) {
      navigate("/signin", { state: { from: "/groups" } });
      return;
    }
    setCreateOpen(true);
  };

  const respondInvite = async (invite, action) => {
    if (inviteBusyId) return;
    setInviteBusyId(invite.id);
    setInviteError("");
    setInviteNotice("");
    try {
      if (action === "accept") {
        await groupsApi.acceptInvite(invite.id, token);
        setInviteNotice(`You joined ${invite.group?.name || "the group"}.`);
      } else {
        await groupsApi.declineInvite(invite.id, token);
      }
      setInvites((current) => current.filter((item) => item.id !== invite.id));
      clearPageCache("groups:list:");
      if (action === "accept") notifyGroupFeedChanged();
      setReloadKey((value) => value + 1);
    } catch (err) {
      setInviteError(err?.message || "Couldn't update this invitation.");
    } finally {
      setInviteBusyId("");
    }
  };

  return (
    <>
      <Header />
      <main className="container groups-page">
        <section className="groups-head">
          <div>
            <h1>Groups</h1>
            <p className="muted">
              Discover communities, join groups that match your interests, and
              share posts with members.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={17} aria-hidden="true" />
            Create group
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => { if (!token) navigate("/signin", { state: { from: "/groups" } }); else setPaidCreateOpen(true); }}>Create paid group</button>
        </section>

        <div className="groups-toolbar">
          <div className="groups-tabs" role="tablist" aria-label="Group lists">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "discover"}
              className={`groups-tab ${tab === "discover" ? "active" : ""}`}
              onClick={() => setTab("discover")}
            >
              Discover
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "mine"}
              className={`groups-tab ${tab === "mine" ? "active" : ""}`}
              onClick={() => setTab("mine")}
            >
              My groups
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "invites"}
              className={`groups-tab ${tab === "invites" ? "active" : ""}`}
              onClick={() => setTab("invites")}
            >
              Invitations
              {invites.length > 0 && (
                <span className="group-tab-count">{invites.length}</span>
              )}
            </button>
          </div>

          {tab === "discover" && (
            <div
              className="group-subtabs groups-discover-switch"
              role="tablist"
              aria-label="Discover view"
            >
              <button
                type="button"
                role="tab"
                aria-selected={discoverView === "feed"}
                className={`group-subtab ${discoverView === "feed" ? "active" : ""}`}
                onClick={() => setDiscoverView("feed")}
              >
                Feed
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={discoverView === "groups"}
                className={`group-subtab ${discoverView === "groups" ? "active" : ""}`}
                onClick={() => setDiscoverView("groups")}
              >
                Explore groups
              </button>
            </div>
          )}

          {tab !== "invites" &&
            !(tab === "discover" && discoverView === "feed") && (
            <div className="groups-toolbar-right">
              <label className="groups-sort">
                <span className="sr-only">Sort groups</span>
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
                  aria-label="Sort groups"
                >
                  {GROUP_SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="groups-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={queryInput}
                  onChange={(event) => setQueryInput(event.target.value)}
                  placeholder="Search groups by name or topic"
                  aria-label="Search groups"
                />
              </label>
            </div>
          )}
        </div>

        {tab !== "invites" &&
          !(tab === "discover" && discoverView === "feed") && (
          <div className="groups-categories" role="group" aria-label="Filter by category">
            {GROUP_CATEGORIES.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`groups-category-chip ${category === item.value ? "active" : ""}`}
                aria-pressed={category === item.value}
                onClick={() => setCategory(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {tab === "discover" && discoverView === "feed" ? (
          <section className="groups-feed" aria-label="Public group feed">
            <div className="groups-feed-head">
              <div>
                <h2>Group feed</h2>
                <p className="muted">
                  Fresh posts from public groups, just like your home feed.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setDiscoverView("groups")}
              >
                Explore groups
              </button>
            </div>

            {discoverFeed.loading && discoverFeed.posts.length === 0 ? (
              <div className="group-post-skeletons" aria-hidden="true">
                {Array.from({ length: 3 }, (_, index) => (
                  <div
                    key={index}
                    className="group-post-card group-post-skeleton"
                  >
                    <div className="group-skeleton-line short" />
                    <div className="group-skeleton-line" />
                    <div className="group-skeleton-line" />
                  </div>
                ))}
              </div>
            ) : discoverFeed.error && discoverFeed.posts.length === 0 ? (
              <div className="group-empty-card">
                <p className="alert alert-error">{discoverFeed.error}</p>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={discoverFeed.reload}
                >
                  Try again
                </button>
              </div>
            ) : discoverFeed.posts.length === 0 ? (
              <section className="group-empty-card">
                <Users size={30} aria-hidden="true" />
                <h2>No public group posts yet</h2>
                <p className="muted">
                  Join or create a group and share the first update.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setDiscoverView("groups")}
                >
                  Explore groups
                </button>
              </section>
            ) : (
              <>
                <div className="group-post-list">
                  {discoverFeed.posts.map((post) => (
                    <GroupPostCard
                      key={post.id}
                      post={post}
                      slug={post.group?.slug}
                      account={account}
                      token={token}
                      onDelete={discoverFeed.deletePost}
                      onReactionChange={discoverFeed.updateReaction}
                      onVoteChange={discoverFeed.updateVote}
                      onPostUpdated={discoverFeed.updatePost}
                    />
                  ))}
                </div>
                {discoverFeed.error && (
                  <p className="groups-inline-error" role="status">
                    {discoverFeed.error}
                  </p>
                )}
                {discoverFeed.hasMore && (
                  <div className="groups-load-more">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={discoverFeed.loadMore}
                      disabled={discoverFeed.loadingMore}
                    >
                      {discoverFeed.loadingMore
                        ? "Loading more…"
                        : "Load more posts"}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        ) : tab === "invites" ? (
          !token ? (
            <section className="group-empty-card">
              <Users size={30} aria-hidden="true" />
              <h2>Sign in to see your invitations</h2>
              <p className="muted">Group invitations will appear here.</p>
              <Link
                to="/signin"
                state={{ from: "/groups" }}
                className="btn btn-primary"
              >
                Sign in
              </Link>
            </section>
          ) : invitesLoading && invites.length === 0 ? (
            <div className="groups-grid" aria-hidden="true">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="group-card group-card-skeleton">
                  <div className="group-skeleton-cover" />
                  <div className="group-card-body">
                    <div className="group-skeleton-line" />
                    <div className="group-skeleton-line short" />
                  </div>
                </div>
              ))}
            </div>
          ) : invites.length === 0 ? (
            <section className="group-empty-card">
              <Users size={30} aria-hidden="true" />
              <h2>No pending invitations</h2>
              <p className="muted">
                When someone invites you to a group, you'll see it here.
              </p>
            </section>
          ) : (
            <>
              {inviteError && (
                <p className="alert alert-error" role="alert">
                  {inviteError}
                </p>
              )}
              {inviteNotice && (
                <p className="alert alert-success" role="status">
                  {inviteNotice}
                </p>
              )}
              <div className="groups-invite-list">
                {invites.map((invite) => {
                  const cover = getGroupCoverUrl(invite.group?.coverUrl, 400);
                  const inviter = invite.inviter;
                  const inviterName =
                    inviter?.displayName || inviter?.username || "Someone";
                  const busy = inviteBusyId === invite.id;
                  return (
                    <article key={invite.id} className="groups-invite-card">
                      <Link
                        to={`/groups/${encodeURIComponent(invite.group.slug)}`}
                        className="groups-invite-cover"
                      >
                        {cover ? (
                          <img src={cover} alt="" loading="lazy" decoding="async" />
                        ) : (
                          <span aria-hidden="true">
                            <Users size={28} />
                          </span>
                        )}
                      </Link>
                      <div className="groups-invite-body">
                        <div className="groups-invite-copy">
                          <Link
                            to={`/groups/${encodeURIComponent(invite.group.slug)}`}
                            className="groups-invite-name"
                          >
                            {invite.group.name}
                          </Link>
                          <span className="group-category-chip">
                            {GROUP_CATEGORY_LABEL[invite.group.category] || "General"}
                          </span>
                          <p className="groups-invite-meta">
                            <img
                              src={getAvatarUrl(inviter, 64)}
                              alt=""
                              className="group-avatar group-avatar-sm"
                              loading="lazy"
                              decoding="async"
                            />
                            <span>
                              <strong>{inviterName}</strong> invited you ·{" "}
                              {formatRelativeTime(invite.createdAt)}
                            </span>
                          </p>
                        </div>
                        <div className="groups-invite-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => respondInvite(invite, "accept")}
                            disabled={busy}
                          >
                            <Check size={14} aria-hidden="true" />
                            {busy ? "Please wait…" : "Accept"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => respondInvite(invite, "decline")}
                            disabled={busy}
                          >
                            <X size={14} aria-hidden="true" />
                            Decline
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )
        ) : tab === "mine" && !token ? (
          <section className="group-empty-card">
            <Users size={30} aria-hidden="true" />
            <h2>Sign in to see your groups</h2>
            <p className="muted">
              Join or create groups to see them here.
            </p>
            <Link
              to="/signin"
              state={{ from: "/groups" }}
              className="btn btn-primary"
            >
              Sign in
            </Link>
          </section>
        ) : status === "loading" ? (
          <div className="groups-grid" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="group-card group-card-skeleton">
                <div className="group-skeleton-cover" />
                <div className="group-card-body">
                  <div className="group-skeleton-line" />
                  <div className="group-skeleton-line short" />
                </div>
              </div>
            ))}
          </div>
        ) : status === "error" ? (
          <div className="group-empty-card">
            <p className="alert alert-error">{error}</p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              Try again
            </button>
          </div>
        ) : groups.length === 0 ? (
          <section className="group-empty-card">
            <Users size={30} aria-hidden="true" />
            <h2>
              {query
                ? "No groups match your search"
                : tab === "mine"
                  ? "You haven't joined any groups yet"
                  : "No groups yet"}
            </h2>
            <p className="muted">
              {tab === "mine"
                ? "Discover public groups or create your own."
                : "Be the first to start a community on anyBlog."}
            </p>
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              Create group
            </button>
          </section>
        ) : (
          <>
            <div className="groups-grid">
              {groups.map((group) => (
                <GroupCard key={group.id} group={group} />
              ))}
            </div>
            {error && (
              <p className="groups-inline-error" role="status">
                {error}
              </p>
            )}
            {hasMore && (
              <div className="groups-load-more">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? "Loading more…" : "Load more groups"}
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {createOpen && token && (
        <GroupFormModal
          mode="create"
          token={token}
          onClose={() => setCreateOpen(false)}
          onSaved={(group) => {
            setCreateOpen(false);
            if (group?.slug) {
              navigate(`/groups/${encodeURIComponent(group.slug)}`);
            }
          }}
        />
      )}
      {paidCreateOpen && token && <div className="group-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaidCreateOpen(false); }}><section className="group-modal card" role="dialog" aria-modal="true" aria-labelledby="paid-group-title"><h2 id="paid-group-title">Create a dedicated paid group</h2><p className="muted">A membership-locked Discuss room is created automatically.</p>{paidCreateError && <p className="alert alert-error">{paidCreateError}</p>}<form className="stack" onSubmit={async (event) => { event.preventDefault(); setPaidCreateBusy(true); setPaidCreateError(""); try { const result = await groupsApi.createPaid({ ...paidDraft, priceBdt: Number(paidDraft.priceBdt) }, token); setPaidCreateOpen(false); navigate(`/groups/${encodeURIComponent(result?.data?.slug)}`); } catch (err) { setPaidCreateError(err.message || "Could not create paid group."); } finally { setPaidCreateBusy(false); } }}><label>Group name<input required maxLength={120} value={paidDraft.name} onChange={(event) => setPaidDraft({ ...paidDraft, name: event.target.value })} /></label><label>Short tagline<input maxLength={180} value={paidDraft.tagline} onChange={(event) => setPaidDraft({ ...paidDraft, tagline: event.target.value })} /></label><label>Description<textarea maxLength={2000} value={paidDraft.description} onChange={(event) => setPaidDraft({ ...paidDraft, description: event.target.value })} /></label><label>One-time price (BDT)<input type="number" min="1" step="1" required value={paidDraft.priceBdt} onChange={(event) => setPaidDraft({ ...paidDraft, priceBdt: event.target.value })} /></label><div className="group-modal-actions"><button className="btn btn-secondary" type="button" onClick={() => setPaidCreateOpen(false)}>Cancel</button><button className="btn btn-primary" disabled={paidCreateBusy}>{paidCreateBusy ? "Creating…" : "Create paid group"}</button></div></form></section></div>}
    </>
  );
}
