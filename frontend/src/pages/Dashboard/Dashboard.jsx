import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  Settings,
  SquarePen,
  UserPlus,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { postApi } from "../../api/posts.js";
import { userApi } from "../../api/users.js";
import Header from "../../Components/Header.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import SmartLoader from "../../Components/SmartLoader.jsx";
import EditPostModal from "./Components/EditPostModal.jsx";
import ConfirmDeleteModal from "./Components/ConfirmDeleteModal.jsx";
import PostRow from "./Components/PostRow.jsx";
import SocialLink from "./Components/SocialLink.jsx";
import { SOCIAL_LINKS } from "./Components/constants.js";
import { getAvatarUrl } from "./Components/helpers.js";
import "./Dashboard.css";

export default function Dashboard() {
  const { username: paramUsername } = useParams();
  const { account, token, loading: authLoading } = useAuth();
  const nav = useNavigate();

  const effectiveUsername = paramUsername || account?.username;

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterState, setFilterState] = useState({
    username: effectiveUsername,
    value: "all",
  });
  const filter =
    filterState.username === effectiveUsername ? filterState.value : "all";
  const setFilter = (value) =>
    setFilterState({ username: effectiveUsername, value });
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [followBusy, setFollowBusy] = useState(false);
  const [followError, setFollowError] = useState("");
  const [successToast, setSuccessToast] = useState(null);

  useEffect(() => {
    if (!successToast) return undefined;

    const timeoutId = window.setTimeout(() => setSuccessToast(null), 4500);
    return () => window.clearTimeout(timeoutId);
  }, [successToast]);

  const successToastNotice = successToast
    ? createPortal(
        <div className="dash-toast" role="status" aria-live="polite">
          <span>{successToast.message}</span>
          <button
            type="button"
            className="dash-toast-dismiss"
            onClick={() => setSuccessToast(null)}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>,
        document.body
      )
    : null;

  const fetchProfile = useCallback(async ({ showLoader = true } = {}) => {
    if (!effectiveUsername) {
      setLoading(false);
      setError("No username provided.");
      return;
    }

    if (showLoader) setLoading(true);
    setError("");

    try {
      // Token is optional: guests get public posts; owners can get drafts too.
      const res = await userApi.getProfile(effectiveUsername, token);
      setProfile(res?.data ?? res);
    } catch (err) {
      setProfile(null);
      setError(err?.message || "Failed to load profile.");
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [effectiveUsername, token]);

  useEffect(() => {
    if (authLoading) return;
    fetchProfile();
  }, [authLoading, fetchProfile]);

  const handleToggleFollow = async () => {
    if (!profile) return;

    // Backend follow route is /users/:userId/follow — pass the UUID, not username.
    const targetId = profile.account.id;

    if (!account) {
      nav("/signin", { state: { from: `/user/${profile.account.username}` } });
      return;
    }

    if (followBusy) return;

    const previous = profile;
    const wasFollowing = Boolean(profile.relationship?.isFollowing);

    setFollowBusy(true);
    setFollowError("");
    setProfile((p) => ({
      ...p,
      relationship: {
        ...p.relationship,
        isFollowing: !wasFollowing,
      },
      stats: {
        ...p.stats,
        followersCount: Math.max(
          0,
          (p.stats?.followersCount ?? 0) + (wasFollowing ? -1 : 1)
        ),
      },
    }));

    try {
      const res = wasFollowing
        ? await userApi.unfollow(targetId, token)
        : await userApi.follow(targetId, token);
      const d = res?.data ?? res;

      setProfile((p) => ({
        ...p,
        relationship: {
          isFollowing:
            typeof d.isFollowing === "boolean"
              ? d.isFollowing
              : typeof d.following === "boolean"
                ? d.following
                : !wasFollowing,
          followsYou:
            typeof d.followsYou === "boolean"
              ? d.followsYou
              : Boolean(p.relationship?.followsYou),
        },
        stats: {
          ...p.stats,
          followersCount: Number(
            d.followersCount ?? p.stats?.followersCount ?? 0
          ),
        },
      }));
    } catch (err) {
      setProfile(previous);
      setFollowError(
        err?.message || "Could not update follow. Please try again."
      );
    } finally {
      setFollowBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;

    setDeleteBusy(true);
    setDeleteError("");

    try {
      await postApi.deletePost(deleting.id, token);
      setDeleting(null);
      setDeleteError("");
      setSuccessToast({ message: "Post deleted successfully." });
      await fetchProfile({ showLoader: false });
    } catch (err) {
      setDeleteError(err.message || "Could not delete post.");
    } finally {
      setDeleteBusy(false);
    }
  };

  if (authLoading || loading) {
    return (
      <>
        <Header />
        <main className="container dash-container">
          {authLoading ? (
            <PageLoader label="Loading your account…" />
          ) : (
            <SmartLoader variant="profile" label="Loading profile…" />
          )}
        </main>
        {successToastNotice}
      </>
    );
  }

  if (error || !profile) {
    return (
      <>
        <Header />
        <main className="container dash-container">
          <div className="alert alert-error">
            {error || "Profile not found."}
          </div>
          <Link to="/" className="btn btn-ghost">
            Back to feed
          </Link>
        </main>
        {successToastNotice}
      </>
    );
  }

  const user = profile.account;
  const stats = profile.stats ?? {};

  // Trust backend isOwner when present; fall back to username comparison so the
  // owner UI still appears if the backend hasn't been patched yet.
  const isOwner =
    Boolean(account) &&
    (profile.isOwner === true ||
      (typeof account.username === "string" &&
        typeof user.username === "string" &&
        account.username.toLowerCase() === user.username.toLowerCase()));

  const allPosts = profile.posts ?? [];

  const isFollowing = Boolean(profile.relationship?.isFollowing);
  const followsYou = Boolean(profile.relationship?.followsYou);
  const followLabel = isFollowing
    ? "Following"
    : followsYou
      ? "Follow back"
      : "Follow";

  const visiblePosts = isOwner
    ? allPosts
    : allPosts.filter((p) => p.status === "published");
  const filteredPosts =
    filter === "all"
      ? visiblePosts
      : visiblePosts.filter((p) => p.status === filter);

  const avatarUrl = getAvatarUrl(user);
  const socials = SOCIAL_LINKS.map((s) => ({
    ...s,
    url: user[s.key],
  })).filter((s) => Boolean(s.url));
  const joinedAt = user.createdAt ? new Date(user.createdAt) : null;
  const joinedLabel =
    joinedAt && !Number.isNaN(joinedAt.getTime())
      ? joinedAt.toLocaleDateString(undefined, {
          month: "long",
          year: "numeric",
        })
      : null;

  return (
    <>
      <Header>
        {isOwner ? (
          <Link
            to="/settings"
            className="btn btn-ghost btn-sm"
            aria-label="Settings"
            title="Settings"
          >
            <Settings size={16} aria-hidden="true" />
          </Link>
        ) : !account ? (
          <Link
            to="/signin"
            state={{ from: `/user/${user.username}` }}
            className="btn btn-primary btn-sm"
          >
            Sign in
          </Link>
        ) : null}
      </Header>

      <main className="container dash-container">
        <section className="dash-profile">
          <div className="dash-cover" aria-hidden="true">
            <span>ANYBLOG COMMUNITY</span>
          </div>

          <img
            src={avatarUrl}
            alt={user.username}
            className="dash-avatar"
          />

          <div className="dash-profile-body">
            <h1 className="dash-name">
              {user.displayName || user.username}
              {isOwner && (
                <span
                  className={`dash-badge ${account.emailVerified ? "ok" : "warn"}`}
                >
                  {account.emailVerified ? "verified" : "unverified"}
                </span>
              )}
            </h1>

            <div className="dash-sub">
              <span className="dash-handle">@{user.username}</span>
              {!isOwner && account && followsYou && (
                <span className="dash-follows-you">Follows you</span>
              )}
              {isOwner && (
                <>
                  <span className="dash-sub-sep">•</span>
                  <span>{account.email}</span>
                </>
              )}
            </div>

            <div className="dash-follow-counts">
              <span className="dash-count">
                <strong>{stats.followersCount ?? 0}</strong>{" "}
                {(stats.followersCount ?? 0) === 1
                  ? "follower"
                  : "followers"}
              </span>
              <span className="dash-count">
                <strong>{stats.followingCount ?? 0}</strong> following
              </span>
            </div>

          </div>

          {isOwner ? (
            <div className="dash-actions">
              <Link to="/write" className="btn btn-primary">
                <SquarePen size={16} /> Write a Post
              </Link>
              <Link to="/profile" className="btn btn-ghost">
                Edit Profile
              </Link>
            </div>
          ) : (
            <div className="dash-actions">
              <button
                type="button"
                className={`btn ${
                  isFollowing ? "btn-ghost dash-following" : "btn-primary"
                }`}
                onClick={handleToggleFollow}
                disabled={followBusy}
                aria-pressed={isFollowing}
                title={isFollowing ? "Click to unfollow" : undefined}
              >
                {isFollowing ? (
                  <UserCheck size={16} />
                ) : (
                  <UserPlus size={16} />
                )}{" "}
                {followLabel}
              </button>
              {followError && (
                <span className="dash-follow-error">{followError}</span>
              )}
            </div>
          )}
        </section>

        <section className="dash-about" aria-labelledby="dash-about-title">
          <div className="dash-about-story">
            <span className="dash-side-kicker">GET TO KNOW THE WRITER</span>
            <h2 id="dash-about-title">About</h2>
            <p className="dash-about-bio">
              {user.bio ||
                (isOwner
                  ? "Add a short bio to introduce yourself to the anyBlog community."
                  : "This writer hasn't added a bio yet.")}
            </p>
            {!user.bio && isOwner && (
              <Link to="/profile" className="dash-about-action">
                Write your bio <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>

          <div className="dash-about-details">
            {joinedLabel && (
              <div className="dash-joined">
                <CalendarDays size={16} aria-hidden="true" />
                <span>Member since {joinedLabel}</span>
              </div>
            )}

            <div className="dash-about-socials">
              <h3>Find me online</h3>
              {socials.length > 0 ? (
                <div className="dash-socials" aria-label="Social links">
                  {socials.map((social) => (
                    <SocialLink
                      key={social.key}
                      href={social.url}
                      label={social.label}
                      Icon={social.Icon}
                    />
                  ))}
                </div>
              ) : isOwner ? (
                <Link to="/profile" className="dash-about-action">
                  Add social links <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <p className="dash-about-empty">No social links shared.</p>
              )}
            </div>
          </div>
        </section>

        <div className="dash-content-grid">
          <div className="dash-main-column">
            <section className="dash-stats" aria-label="Post filters">
              {isOwner ? (
                <>
                  <button
                    type="button"
                    className={`dash-stat ${filter === "all" ? "active" : ""}`}
                    onClick={() => setFilter("all")}
                  >
                    <span className="dash-stat-num">{stats.totalPosts ?? 0}</span>
                    <span className="dash-stat-label">All posts</span>
                  </button>
                  <button
                    type="button"
                    className={`dash-stat ${
                      filter === "published" ? "active" : ""
                    }`}
                    onClick={() => setFilter("published")}
                  >
                    <span className="dash-stat-num">
                      {stats.publishedPosts ?? 0}
                    </span>
                    <span className="dash-stat-label">Published</span>
                  </button>
                  <button
                    type="button"
                    className={`dash-stat ${filter === "draft" ? "active" : ""}`}
                    onClick={() => setFilter("draft")}
                  >
                    <span className="dash-stat-num">{stats.draftPosts ?? 0}</span>
                    <span className="dash-stat-label">Drafts</span>
                  </button>
                </>
              ) : (
                <div className="dash-stat active">
                  <span className="dash-stat-num">
                    {stats.publishedPosts ?? 0}
                  </span>
                  <span className="dash-stat-label">Published stories</span>
                </div>
              )}
            </section>

            <section className="dash-posts">
              <div className="dash-posts-head">
                <h3>{isOwner ? "Your stories" : "Stories"}</h3>
                {isOwner && filter !== "all" && (
                  <button
                    type="button"
                    className="dash-clear-filter"
                    onClick={() => setFilter("all")}
                  >
                    Clear filter ✕
                  </button>
                )}
              </div>

              {filteredPosts.length === 0 ? (
                isOwner ? (
                  <div className="dash-empty">
                    <p className="muted">
                      {filter === "all"
                        ? "You haven't written anything yet."
                        : `No ${filter} posts.`}
                    </p>
                    {filter === "all" && (
                      <Link to="/write" className="btn btn-primary">
                        Write your first story
                      </Link>
                    )}
                  </div>
                ) : (
                  <p className="muted">No published stories yet.</p>
                )
              ) : (
                <div className="stack">
                  {filteredPosts.map((post) => (
                    <PostRow
                      key={post.id}
                      post={post}
                      username={user.username}
                      isOwner={isOwner}
                      onEdit={(postId) => {
                        setSuccessToast(null);
                        setEditing(postId);
                      }}
                      onDelete={(p) => {
                        setSuccessToast(null);
                        setDeleteError("");
                        setDeleting(p);
                      }}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="dash-sidebar">
            <section className="dash-side-note">
              <span className="dash-side-kicker">THE COMMUNITY</span>
              <p>Good ideas grow when they’re shared.</p>
              {!isOwner && !account && (
                <Link
                  to="/signup"
                  className="dash-join-link"
                >
                  Join anyBlog <span aria-hidden="true">→</span>
                </Link>
              )}
            </section>
          </aside>
        </div>
      </main>

      {successToastNotice}

      {editing && isOwner && (
        <EditPostModal
          postId={editing}
          token={token}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setSuccessToast({ message: "Post updated successfully." });
            await fetchProfile({ showLoader: false });
          }}
        />
      )}

      {deleting && isOwner && (
        <ConfirmDeleteModal
          post={deleting}
          onClose={() => {
            if (!deleteBusy) setDeleting(null);
          }}
          onConfirm={handleConfirmDelete}
          busy={deleteBusy}
          error={deleteError}
        />
      )}
    </>
  );
}