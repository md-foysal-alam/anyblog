import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  Clapperboard,
  Droplet,
  Eye,
  EyeOff,
  FileText,
  Flag,
  ImagePlus,
  Mail,
  MapPin,
  BriefcaseBusiness,
  GraduationCap,
  Heart,
  Cake,
  Languages,
  Sparkles,
  MessageSquareMore,
  Phone,
  Settings,
  SquarePen,
  UserPlus,
  UserCheck,
  Users,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { postApi } from "../../api/posts.js";
import { userApi } from "../../api/users.js";
import { discussApi } from "../../api/discuss.js";
import { request } from "../../api/base.js";
import { getOptimizedImageUrl } from "../../api/mediaUrl.js";
import { getPageCache, setPageCache } from "../../utils/pageCache.js";
import usePageMeta from "../../hooks/usePageMeta.js";
import { SITE_URL } from "../../config/site.js";
import Header from "../../Components/Header.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import SmartLoader from "../../Components/SmartLoader.jsx";
import ConfirmDeleteModal from "./Components/ConfirmDeleteModal.jsx";
import ReportModal from "../../Components/ReportModal.jsx";
import DashboardReels from "./Components/DashboardReels.jsx";
import PostRow from "./Components/PostRow.jsx";
import SocialLink from "./Components/SocialLink.jsx";
import { SOCIAL_LINKS } from "./Components/constants.js";
import { getAvatarUrl } from "./Components/helpers.js";
import { invalidateFeedCache } from "../Feed/feedCache.js";
import "./Dashboard.css";

// Editor and connection modals are large and only opened on demand.
const EditPostModal = lazy(() => import("./Components/EditPostModal.jsx"));
const ConnectionsModal = lazy(
  () => import("./Components/ConnectionsModal.jsx")
);

export default function Dashboard() {
  const { username: paramUsername } = useParams();
  const { account, token, loading: authLoading, refreshAccount } = useAuth();
  const nav = useNavigate();

  const effectiveUsername = paramUsername || account?.username;
  const profileCacheKey = effectiveUsername
    ? `profile:${effectiveUsername.toLowerCase()}:${token || "guest"}`
    : "";

  const [profile, setProfile] = useState(() =>
    profileCacheKey ? getPageCache(profileCacheKey) ?? null : null
  );
  const [loading, setLoading] = useState(
    () => !profileCacheKey || !getPageCache(profileCacheKey)
  );
  const [error, setError] = useState("");
  const [groupsBusy, setGroupsBusy] = useState(false);
  const [groupsError, setGroupsError] = useState("");
  const [tabState, setTabState] = useState({
    username: effectiveUsername,
    value: "posts",
  });
  const activeTab =
    tabState.username === effectiveUsername ? tabState.value : "posts";
  const setActiveTab = (value) =>
    setTabState({ username: effectiveUsername, value });
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [followBusy, setFollowBusy] = useState(false);
  const [followError, setFollowError] = useState("");
  const [messageBusy, setMessageBusy] = useState(false);
  const [messageError, setMessageError] = useState("");
  const [reportUserOpen, setReportUserOpen] = useState(false);
  const [connectionsTab, setConnectionsTab] = useState(null);
  const [successToast, setSuccessToast] = useState(null);
  const [reelSummary, setReelSummary] = useState(null);
  const showReelToast = useCallback((message) => {
    if (message) setSuccessToast({ message });
  }, []);

  useEffect(() => {
    if (!successToast) return undefined;

    const timeoutId = window.setTimeout(() => setSuccessToast(null), 4500);
    return () => window.clearTimeout(timeoutId);
  }, [successToast]);

  const profileAccount = profile?.account;
  const metaUsername = profileAccount?.username || effectiveUsername;
  const profilePath = metaUsername
    ? `/user/${encodeURIComponent(metaUsername)}`
    : "/";
  const profileImage = profileAccount?.avatarUrl
    ? getOptimizedImageUrl(profileAccount.avatarUrl, 1200)
    : undefined;

  usePageMeta({
    title: profileAccount
      ? `${profileAccount.displayName || profileAccount.username} (@${profileAccount.username})`
      : metaUsername
        ? `${metaUsername} profile`
        : "Profile",
    description:
      profileAccount?.bio ||
      (metaUsername
        ? `Read stories and updates from @${metaUsername} on anyBlog.`
        : undefined),
    path: profilePath,
    image: profileImage,
    type: "profile",
    noindex: !authLoading && !loading && !profile,
    jsonLd: profileAccount
      ? {
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          mainEntity: {
            "@type": "Person",
            name: profileAccount.displayName || profileAccount.username,
            alternateName: `@${profileAccount.username}`,
            ...(profileAccount.bio ? { description: profileAccount.bio } : {}),
            ...(profileImage ? { image: profileImage } : {}),
            url: new URL(profilePath, `${SITE_URL}/`).toString(),
          },
        }
      : undefined,
  });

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
      const nextProfile = res?.data ?? res;
      setProfile(nextProfile);
      if (profileCacheKey) setPageCache(profileCacheKey, nextProfile);
    } catch (err) {
      // Keep showing cached profile data if a quiet refresh fails.
      if (!profileCacheKey || !getPageCache(profileCacheKey)) {
        setProfile(null);
        setError(err?.message || "Failed to load profile.");
      }
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [effectiveUsername, token, profileCacheKey]);

  useEffect(() => {
    if (authLoading) return;
    const loadProfile = async () => {
      await Promise.resolve();
      fetchProfile({
        showLoader: !profileCacheKey || !getPageCache(profileCacheKey),
      });
    };
    loadProfile();
  }, [authLoading, fetchProfile, profileCacheKey]);

  useEffect(() => {
    if (profile && profileCacheKey) {
      setPageCache(profileCacheKey, profile);
    }
  }, [profile, profileCacheKey]);

  const handleToggleGroups = async () => {
    if (!profile || !token || groupsBusy) return;
    const nextVisible = profile.showGroupsOnProfile === false;
    const previous = profile;
    setGroupsBusy(true);
    setGroupsError("");
    setProfile((current) => ({
      ...current,
      showGroupsOnProfile: nextVisible,
    }));
    try {
      await request("/profile", {
        method: "PUT",
        body: { showGroupsOnProfile: nextVisible },
        token,
      });
      await refreshAccount();
    } catch (err) {
      setProfile(previous);
      setGroupsError(
        err?.message || "Couldn't update group visibility. Try again."
      );
    } finally {
      setGroupsBusy(false);
    }
  };

  const handleMessage = async () => {
    if (!profile || !token || messageBusy) return;
    setMessageBusy(true);
    setMessageError("");
    try {
      const data = await discussApi.createConversation(
        profile.account.id,
        token
      );
      const conversationId = data?.conversation?.id;
      if (conversationId) {
        nav(`/discuss/${encodeURIComponent(conversationId)}`);
      } else {
        setMessageError("Couldn't open the conversation.");
      }
    } catch (err) {
      setMessageError(err?.message || "Couldn't open the conversation.");
    } finally {
      setMessageBusy(false);
    }
  };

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
      invalidateFeedCache();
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
  const profileGroups = Array.isArray(profile.groups) ? profile.groups : [];
  const groupsVisible = profile.showGroupsOnProfile !== false;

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

  const publishedPosts = allPosts.filter((p) => p.status === "published");
  const draftPosts = isOwner
    ? allPosts.filter((p) => p.status === "draft")
    : [];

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
       
      </Header>

      <main className="container dash-container">
        <section className="dash-profile">
          <div className={`dash-cover${user.coverUrl ? " has-image" : ""}`}>
            {user.coverUrl && (
              <img
                src={getOptimizedImageUrl(user.coverUrl, 1600)}
                alt=""
                className="dash-cover-img"
                decoding="async"
                loading="eager"
                fetchPriority="high"
              />
            )}
            {isOwner && (
              <Link
                to="/profile"
                className="dash-cover-edit"
                aria-label="Edit cover photo"
              >
                <ImagePlus size={14} aria-hidden="true" />
                <span>{user.coverUrl ? "Edit cover" : "Add cover"}</span>
              </Link>
            )}
          </div>

          <div className="dash-identity">
            <img
              src={avatarUrl}
              alt={user.username}
              className="dash-avatar"
            />

            <div className="dash-profile-body">
              <div>
                  <h1 className="dash-name">
                {user.displayName || user.username}
                {isOwner && (
                  
                  <span
                    className={`dash-badge ${account.emailVerified ? "ok" : "warn"}`}
                        title={account.emailVerified ? "Verified" : "Unverified"}
                  >
                  {account.emailVerified ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-label="Verified"
                    >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                    <span>Unverified</span>
                )}
              </span>

                )}
              </h1>
              
              </div>
              

              <div className="dash-sub">
                <span className="dash-handle">@{user.username}</span>
                
              </div>

              <div className="dash-follow-counts">
                <button
                  type="button"
                  className={`dash-count dash-count-btn ${
                    connectionsTab === "followers" ? "active" : ""
                  }`}
                  onClick={() =>
                    setConnectionsTab((current) =>
                      current === "followers" ? null : "followers"
                    )
                  }
                  aria-expanded={connectionsTab === "followers"}
                >
                  <strong>{stats.followersCount ?? 0}</strong>{" "}
                  {(stats.followersCount ?? 0) === 1
                    ? "follower"
                    : "followers"}
                </button>
                <button
                  type="button"
                  className={`dash-count dash-count-btn ${
                    connectionsTab === "following" ? "active" : ""
                  }`}
                  onClick={() =>
                    setConnectionsTab((current) =>
                      current === "following" ? null : "following"
                    )
                  }
                  aria-expanded={connectionsTab === "following"}
                >
                  <strong>{stats.followingCount ?? 0}</strong> following
                </button>
              </div>
            </div>

            {isOwner ? (
              <div className="dash-actions">
                <Link to="/write" className="btn btn-primary">
                  <SquarePen size={16} aria-hidden="true" /> Post
                </Link>
                <Link to="/profile" className="btn btn-ghost">
                  Edit 
                </Link>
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
                    <UserCheck size={16} aria-hidden="true" />
                  ) : (
                    <UserPlus size={16} aria-hidden="true" />
                  )}{" "}
                  {followLabel}
                </button>
                {followError && (
                  <span className="dash-follow-error" role="alert">
                    {followError}
                  </span>
                )}
                {account && (isFollowing || followsYou) && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={handleMessage}
                    disabled={messageBusy}
                  >
                    <MessageSquareMore size={16} aria-hidden="true" />{" "}
                    {messageBusy ? "Opening…" : "Message"}
                  </button>
                )}
                {account && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setReportUserOpen(true)}
                  >
                    <Flag size={16} aria-hidden="true" /> Report
                  </button>
                )}
                {messageError && (
                  <span className="dash-follow-error" role="alert">
                    {messageError}
                  </span>
                )}
              </div>
            )}
          </div>

          <nav
            className="dash-tabs"
            aria-label="Profile sections"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              className={`dash-tab ${activeTab === "posts" ? "active" : ""}`}
              onClick={() => setActiveTab("posts")}
              aria-selected={activeTab === "posts"}
            >
              Posts
              <span className="dash-tab-count">{publishedPosts.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              className={`dash-tab ${activeTab === "reels" ? "active" : ""}`}
              onClick={() => setActiveTab("reels")}
              aria-selected={activeTab === "reels"}
            >
              Reels
              {reelSummary && (
                <span className="dash-tab-count">
                  {reelSummary.count}
                  {reelSummary.hasMore ? "+" : ""}
                </span>
              )}
            </button>
            {isOwner && (
              <button
                type="button"
                role="tab"
                className={`dash-tab ${activeTab === "drafts" ? "active" : ""}`}
                onClick={() => setActiveTab("drafts")}
                aria-selected={activeTab === "drafts"}
              >
                Drafts
                <span className="dash-tab-count">{draftPosts.length}</span>
              </button>
            )}
            <button
              type="button"
              role="tab"
              className={`dash-tab ${activeTab === "about" ? "active" : ""}`}
              onClick={() => setActiveTab("about")}
              aria-selected={activeTab === "about"}
            >
              About
            </button>
          </nav>
        </section>

        {activeTab === "about" && (
          <div className="dash-about-panel">
            <section className="dash-intro" aria-labelledby="dash-intro-title">
              <h2 id="dash-intro-title">Intro</h2>

              <p className="dash-intro-bio">
                {user.bio ||
                  (isOwner
                    ? "Add a short bio so readers know who you are."
                    : "This writer hasn't added a bio yet.")}
              </p>
              {!user.bio && isOwner && (
                <Link to="/profile" className="dash-text-link">
                  Add a bio
                </Link>
              )}

              <ul className="dash-intro-list">
                {[
                  [MapPin, user.currentCity && `Lives in ${user.currentCity}`],
                  [MapPin, user.hometown && `From ${user.hometown}`],
                  [BriefcaseBusiness, user.workplace && `Works at ${user.workplace}`],
                  [GraduationCap, user.education && `Studied at ${user.education}`],
                  [Heart, user.relationshipStatus],
                  [Cake, user.birthday && new Date(`${user.birthday}T00:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })],
                  [Users, user.gender],
                  [Languages, user.languages && `Speaks ${user.languages}`],
                  [Sparkles, user.interests && `Interests: ${user.interests}`],
                ].filter(([, value]) => Boolean(value)).map(([Icon, value]) => (
                  <li key={value}>
                    <Icon size={18} aria-hidden="true" />
                    <span>{value}{isOwner && !user.showPersonalDetailsOnProfile && <small className="dash-private-tag">Private</small>}</span>
                  </li>
                ))}
                {user.bloodGroup && (
                  <li>
                    <Droplet size={18} aria-hidden="true" />
                    <span>
                      Blood group <strong>{user.bloodGroup}</strong>
                    </span>
                  </li>
                )}
                {!user.bloodGroup && isOwner && (
                  <Link to="/profile" className="dash-text-link">
                    Add blood group
                  </Link>
                )}

                <li>
                  <FileText size={18} aria-hidden="true" />
                  <span>
                    <strong>{stats.publishedPosts ?? 0}</strong> published{" "}
                    {(stats.publishedPosts ?? 0) === 1 ? "post" : "posts"}
                  </span>
                </li>
                {reelSummary && (
                  <li>
                    <Clapperboard size={18} aria-hidden="true" />
                    <span>
                      <strong>
                        {reelSummary.count}
                        {reelSummary.hasMore ? "+" : ""}
                      </strong>{" "}
                      {reelSummary.count === 1 && !reelSummary.hasMore
                        ? "reel"
                        : "reels"}
                    </span>
                  </li>
                )}
                {isOwner && account.email && (
                  <li>
                    <Mail size={18} aria-hidden="true" />
                    <span className="dash-intro-email">{account.email}</span>
                  </li>
                )}
                {user.phoneNumber && (
                  <li>
                    <Phone size={18} aria-hidden="true" />
                    <span className="dash-intro-phone">
                      <a href={`tel:${user.phoneNumber.replace(/\s+/g, "")}`}>
                        {user.phoneNumber}
                      </a>
                      {isOwner && !user.showPhoneOnProfile && (
                        <small className="dash-private-tag">Private</small>
                      )}
                    </span>
                  </li>
                )}
                {joinedLabel && (
                  <li>
                    <CalendarDays size={18} aria-hidden="true" />
                    <span>Joined {joinedLabel}</span>
                  </li>
                )}
              </ul>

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
                <Link to="/profile" className="dash-text-link">
                  Add social links
                </Link>
              ) : null}
            </section>

            {(isOwner || profileGroups.length > 0) && (
              <section
                className={`dash-groups${
                  isOwner && !groupsVisible ? " is-hidden-from-others" : ""
                }`}
                aria-labelledby="dash-groups-title"
              >
                <div className="dash-groups-head">
                  <h2 id="dash-groups-title">Groups</h2>
                  {isOwner && profileGroups.length > 0 && (
                    <button
                      type="button"
                      className="dash-groups-visibility"
                      onClick={handleToggleGroups}
                      disabled={groupsBusy}
                      aria-pressed={groupsVisible}
                      title={
                        groupsVisible
                          ? "Hide group icons from other people"
                          : "Show group icons to everyone"
                      }
                    >
                      {groupsVisible ? (
                        <EyeOff size={14} aria-hidden="true" />
                      ) : (
                        <Eye size={14} aria-hidden="true" />
                      )}
                      {groupsBusy
                        ? "Saving…"
                        : groupsVisible
                          ? "Hide from others"
                          : "Show to everyone"}
                    </button>
                  )}
                </div>

                {isOwner && !groupsVisible && (
                  <p className="dash-groups-note">
                    Hidden from other people. Only you can see these icons.
                  </p>
                )}
                {groupsError && (
                  <p className="dash-groups-error" role="alert">
                    {groupsError}
                  </p>
                )}

                {profileGroups.length > 0 ? (
                  <div className="dash-group-icons" aria-label="Joined groups">
                    {profileGroups.map((group) => {
                      const cover = group.coverUrl
                        ? getOptimizedImageUrl(group.coverUrl, 128)
                        : "";
                      return (
                        <Link
                          key={group.id}
                          to={`/groups/${encodeURIComponent(group.slug)}`}
                          className="dash-group-icon"
                          title={group.name}
                          aria-label={`Open group ${group.name}`}
                        >
                          {cover ? (
                            <img
                              src={cover}
                              alt=""
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <Users size={18} aria-hidden="true" />
                          )}
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <Link to="/groups" className="dash-text-link">
                    Join or create groups
                  </Link>
                )}
              </section>
            )}

            {!isOwner && !account && (
              <section className="dash-join">
                <h2>Write on anyBlog</h2>
                <p>Create an account to publish posts and follow writers.</p>
                <Link to="/signup" className="btn btn-primary btn-sm">
                  Create account
                </Link>
              </section>
            )}
          </div>
        )}

        {activeTab === "reels" && (
          <DashboardReels
            username={user.username}
            token={token}
            isOwner={isOwner}
            onToast={showReelToast}
            onSummaryChange={setReelSummary}
          />
        )}

        {activeTab === "posts" && (
          <section className="dash-posts" aria-labelledby="dash-posts-title">
            <div className="dash-posts-head">
              <h2 id="dash-posts-title">{isOwner ? "Your posts" : "Posts"}</h2>
            </div>

            {publishedPosts.length === 0 ? (
              isOwner ? (
                <div className="dash-empty">
                  <p>You haven't published anything yet.</p>
                  <Link to="/write" className="btn btn-primary btn-sm">
                    Write your first post
                  </Link>
                </div>
              ) : (
                <div className="dash-empty">
                  <p>No published posts yet.</p>
                </div>
              )
            ) : (
              <div className="dash-post-list">
                {publishedPosts.map((post) => (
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
        )}

        {activeTab === "drafts" && isOwner && (
          <section className="dash-posts" aria-labelledby="dash-drafts-title">
            <div className="dash-posts-head">
              <h2 id="dash-drafts-title">Drafts</h2>
            </div>

            {draftPosts.length === 0 ? (
              <div className="dash-empty">
                <p>You have no drafts.</p>
                <Link to="/write" className="btn btn-primary btn-sm">
                  Start writing
                </Link>
              </div>
            ) : (
              <div className="dash-post-list">
                {draftPosts.map((post) => (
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
        )}
      </main>

      {successToastNotice}

      {connectionsTab && (
        <Suspense fallback={null}>
          <ConnectionsModal
            username={user.username}
            tab={connectionsTab}
            account={account}
            token={token}
            onClose={() => setConnectionsTab(null)}
            onTabChange={setConnectionsTab}
            onNeedAuth={() =>
              nav("/signin", { state: { from: `/user/${user.username}` } })
            }
            onFollowingChange={() => fetchProfile({ showLoader: false })}
            onUserBlocked={(person) => {
              const name =
                person?.displayName || person?.username || "this user";
              setSuccessToast({
                message: `Blocked ${name}. You can unblock them in Settings.`
              });
              fetchProfile({ showLoader: false });
            }}
          />
        </Suspense>
      )}

      {editing && isOwner && (
        <Suspense fallback={null}>
          <EditPostModal
            postId={editing}
            token={token}
            account={account}
            onClose={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              setSuccessToast({ message: "Post updated successfully." });
              await fetchProfile({ showLoader: false });
            }}
          />
        </Suspense>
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

      {reportUserOpen && !isOwner && (
        <ReportModal
          targetType="user"
          targetId={user.id}
          targetLabel={`Report @${user.username}`}
          onClose={() => setReportUserOpen(false)}
        />
      )}
    </>
  );
}
