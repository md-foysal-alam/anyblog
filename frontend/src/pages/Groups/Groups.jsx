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
import {
  formatRelativeTime,
  getGroupCoverUrl,
  GROUP_CATEGORIES,
  GROUP_CATEGORY_LABEL,
  GROUP_SORT_OPTIONS,
} from "./utils.js";
import "./Groups.css";

const PAGE_SIZE = 12;

export default function Groups() {
  usePageMeta({
    title: "Groups",
    description:
      "Discover and join communities on anyBlog. Create a public or private group, share posts, and connect with people who care about the same things.",
    path: "/groups",
  });

  const { account, token } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState("discover");
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("recent");
  const [groups, setGroups] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);

  const [invites, setInvites] = useState([]);
  const [invitesLoading, setInvitesLoading] = useState(false);
  const [inviteBusyId, setInviteBusyId] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteNotice, setInviteNotice] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(queryInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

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
    loadInvites(controller.signal);
    return () => controller.abort();
  }, [loadInvites, reloadKey]);

  useEffect(() => {
    if (tab === "invites") return undefined;
    if (tab === "mine" && !token) {
      setGroups([]);
      setHasMore(false);
      setError("");
      setStatus("ready");
      return undefined;
    }

    const controller = new AbortController();
    setStatus("loading");
    setError("");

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
        setGroups(Array.isArray(data?.groups) ? data.groups : []);
        setHasMore(Boolean(data?.hasMore));
        setNextOffset(Number(data?.nextOffset) || 0);
        setStatus("ready");
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        setError(err?.message || "Couldn't load groups. Please try again.");
        setStatus("error");
      });

    return () => controller.abort();
  }, [tab, query, category, sort, token, reloadKey]);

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
      setGroups((current) => [
        ...current,
        ...(Array.isArray(data?.groups) ? data.groups : []),
      ]);
      setHasMore(Boolean(data?.hasMore));
      setNextOffset(Number(data?.nextOffset) || 0);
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
            <span className="groups-eyebrow">COMMUNITY</span>
            <h1>Groups</h1>
            <p className="muted">
              Find your people, share updates, and grow communities around what
              you care about.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={17} aria-hidden="true" />
            Create group
          </button>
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

          {tab !== "invites" && (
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

        {tab !== "invites" && (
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

        {tab === "invites" ? (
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
    </>
  );
}
