import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Clock,
  Globe2,
  ImagePlus,
  Lock,
  Pencil,
  Plus,
  Send,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import Header from "../../Components/Header.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import { groupsApi } from "../../api/groups.js";
import {
  POST_IMAGE_ASPECT_RATIO,
  uploadPostImage,
  uploadPostVideo,
} from "../../api/media.js";
import { useAuth } from "../../context/AuthContext.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import { getAvatarUrl } from "../../utils/avatar.js";
import { getPageCache, setPageCache } from "../../utils/pageCache.js";
import MarkdownCommentEditor from "../PostDetail/components/MarkdownCommentEditor.jsx";
import GroupFormModal from "./components/GroupFormModal.jsx";
import GroupInviteModal from "./components/GroupInviteModal.jsx";
import GroupMembersPanel from "./components/GroupMembersPanel.jsx";
import GroupModalShell from "./components/GroupModalShell.jsx";
import GroupPostCard from "./components/GroupPostCard.jsx";
import {
  getGroupCoverUrl,
  GROUP_CATEGORY_LABEL,
  GROUP_PRIVACY_LABEL,
} from "./utils.js";
import "./Groups.css";

const ImageCropper = lazy(() => import("../../Components/ImageCropper.jsx"));

const POSTS_PAGE_SIZE = 20;

export default function GroupDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { account, token } = useAuth();

  const groupCacheKey = `groups:detail:${slug || ""}:${token || "guest"}`;
  const postsCacheKey = `groups:posts:${slug || ""}:${token || "guest"}`;
  const cachedGroup = getPageCache(groupCacheKey);
  const cachedPosts = getPageCache(postsCacheKey);

  const [group, setGroup] = useState(() => cachedGroup ?? null);
  const [loading, setLoading] = useState(() => !cachedGroup);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("posts");
  const [editOpen, setEditOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const [posts, setPosts] = useState(() => cachedPosts?.posts ?? []);
  const [postsLoading, setPostsLoading] = useState(() => !cachedPosts);
  const [postsError, setPostsError] = useState("");
  const [postsHasMore, setPostsHasMore] = useState(
    () => cachedPosts?.hasMore ?? false
  );
  const [postsNextOffset, setPostsNextOffset] = useState(
    () => cachedPosts?.nextOffset ?? 0
  );
  const [postsLoadingMore, setPostsLoadingMore] = useState(false);
  const [postsReloadKey, setPostsReloadKey] = useState(0);
  const [composer, setComposer] = useState("");
  const [posting, setPosting] = useState(false);
  const [postMediaFile, setPostMediaFile] = useState(null);
  const [postMediaType, setPostMediaType] = useState("");
  const [postMediaPreview, setPostMediaPreview] = useState("");
  const [postMediaCrop, setPostMediaCrop] = useState(null);
  const [cropperState, setCropperState] = useState(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const canonicalPath = `/groups/${encodeURIComponent(slug || "")}`;

  usePageMeta({
    title: group ? group.name : "Group",
    description:
      group?.description ||
      (group
        ? `Join ${group.name} on anyBlog to share posts and connect with members.`
        : "Community group on anyBlog."),
    path: canonicalPath,
    noindex: Boolean(error) || group?.privacy === "private",
  });

  useEffect(() => {
    let active = true;
    const cachedNow = getPageCache(groupCacheKey);
    if (cachedNow) {
      setGroup(cachedNow);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError("");
    groupsApi
      .get(slug, token)
      .then((res) => {
        if (!active) return;
        const next = res?.data?.group ?? res?.group;
        setGroup(next ?? null);
        if (next) setPageCache(groupCacheKey, next);
        if (!next) setError("Group not found.");
      })
      .catch((err) => {
        if (!active) return;
        if (!cachedNow) {
          setGroup(null);
          setError(err?.message || "Couldn't load this group.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, token, reloadKey, groupCacheKey]);

  useEffect(() => {
    if (group && group.slug === slug) {
      setPageCache(groupCacheKey, group);
    }
  }, [group, slug, groupCacheKey]);

  useEffect(() => {
    if (!group?.canViewContent) {
      setPosts([]);
      setPostsHasMore(false);
      setPostsNextOffset(0);
      setPostsLoading(false);
      setPostsError("");
      return undefined;
    }
    if (group.slug !== slug) return undefined;

    const controller = new AbortController();
    const cachedNow = getPageCache(postsCacheKey);
    if (cachedNow) {
      setPosts(Array.isArray(cachedNow.posts) ? cachedNow.posts : []);
      setPostsHasMore(Boolean(cachedNow.hasMore));
      setPostsNextOffset(Number(cachedNow.nextOffset) || 0);
      setPostsLoading(false);
    } else {
      setPosts([]);
      setPostsHasMore(false);
      setPostsNextOffset(0);
      setPostsLoading(true);
    }
    setPostsError("");
    groupsApi
      .posts(slug, {
        token,
        limit: POSTS_PAGE_SIZE,
        offset: 0,
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        const data = res?.data ?? res;
        const nextPosts = Array.isArray(data?.posts) ? data.posts : [];
        const nextHasMore = Boolean(data?.hasMore);
        const nextOffsetValue = Number(data?.nextOffset) || 0;
        setPosts(nextPosts);
        setPostsHasMore(nextHasMore);
        setPostsNextOffset(nextOffsetValue);
        setPageCache(postsCacheKey, {
          posts: nextPosts,
          hasMore: nextHasMore,
          nextOffset: nextOffsetValue,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        if (!cachedNow) {
          setPostsError(err?.message || "Couldn't load group posts.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setPostsLoading(false);
      });

    return () => controller.abort();
  }, [slug, token, group?.id, group?.canViewContent, group?.slug, postsReloadKey, postsCacheKey]);

  useEffect(() => {
    if (group?.slug !== slug || postsLoading) return;
    setPageCache(postsCacheKey, {
      posts,
      hasMore: postsHasMore,
      nextOffset: postsNextOffset,
    });
  }, [group?.slug, slug, postsLoading, posts, postsHasMore, postsNextOffset, postsCacheKey]);

  const handleMembership = async () => {
    if (!account || !token) {
      navigate("/signin", { state: { from: canonicalPath } });
      return;
    }
    if (!group || actionBusy) return;
    setActionBusy(true);
    setActionError("");
    setNotice("");

    const leaving =
      group.membershipStatus === "active" || group.membershipStatus === "pending";

    try {
      const res = leaving
        ? await groupsApi.leave(group.slug, token)
        : await groupsApi.join(group.slug, token);
      const next = res?.data?.group ?? res?.group;
      if (next) setGroup(next);
      setNotice(
        res?.message ||
          (leaving
            ? "You left the group."
            : next?.membershipStatus === "pending"
              ? "Join request sent."
              : "Welcome to the group!")
      );
    } catch (err) {
      setActionError(err?.message || "Couldn't update your membership.");
    } finally {
      setActionBusy(false);
    }
  };

  const pickPostMedia = (file) => {
    if (!file) return;
    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !isVideo) {
      setActionError("Please choose an image or video file for your post.");
      return;
    }
    if (isImage && file.size > 8 * 1024 * 1024) {
      setActionError("Post images must be under 8 MB.");
      return;
    }
    if (isVideo && file.size > 200 * 1024 * 1024) {
      setActionError("Post videos must be under 200 MB.");
      return;
    }
    setActionError("");
    if (postMediaPreview) URL.revokeObjectURL(postMediaPreview);
    setPostMediaCrop(null);

    if (isImage) {
      setPostMediaFile(null);
      setPostMediaType("");
      setPostMediaPreview("");
      setCropperState({
        file,
        previewUrl: URL.createObjectURL(file),
      });
      return;
    }

    setPostMediaFile(file);
    setPostMediaType("video");
    setPostMediaPreview(URL.createObjectURL(file));
  };

  const clearPostMedia = () => {
    if (postMediaPreview) URL.revokeObjectURL(postMediaPreview);
    setPostMediaFile(null);
    setPostMediaType("");
    setPostMediaPreview("");
    setPostMediaCrop(null);
  };

  const submitPost = async (event) => {
    event?.preventDefault();
    const content = composer.trim();
    if ((!content && !postMediaFile) || posting || !group) return;
    setPosting(true);
    setActionError("");
    setNotice("");
    try {
      let imageUrl = null;
      let videoUrl = null;
      if (postMediaFile) {
        setUploadingMedia(true);
        if (postMediaType === "video") {
          videoUrl = await uploadPostVideo(postMediaFile, token);
        } else {
          imageUrl = await uploadPostImage(
            postMediaFile,
            token,
            postMediaCrop
          );
        }
        setUploadingMedia(false);
      }
      const res = await groupsApi.createPost(
        group.slug,
        { content, imageUrl, videoUrl },
        token
      );
      const post = res?.data?.post ?? res?.post;
      if (post) {
        if (post.status === "pending") {
          setNotice("Your post was submitted for admin approval.");
          setGroup((current) =>
            current
              ? {
                  ...current,
                  pendingPostCount: (current.pendingPostCount || 0) + 1,
                }
              : current
          );
        } else {
          setPosts((current) => [post, ...current]);
          setGroup((current) =>
            current
              ? { ...current, postCount: (current.postCount || 0) + 1 }
              : current
          );
        }
      }
      setComposer("");
      clearPostMedia();
    } catch (err) {
      setActionError(err?.message || "Couldn't publish your post.");
    } finally {
      setPosting(false);
      setUploadingMedia(false);
    }
  };

  const loadMorePosts = async () => {
    if (!group || postsLoadingMore || !postsHasMore) return;
    setPostsLoadingMore(true);
    setPostsError("");
    try {
      const res = await groupsApi.posts(group.slug, {
        token,
        limit: POSTS_PAGE_SIZE,
        offset: postsNextOffset,
      });
      const data = res?.data ?? res;
      setPosts((current) => [
        ...current,
        ...(Array.isArray(data?.posts) ? data.posts : []),
      ]);
      setPostsHasMore(Boolean(data?.hasMore));
      setPostsNextOffset(Number(data?.nextOffset) || 0);
    } catch (err) {
      setPostsError(err?.message || "Couldn't load more posts.");
    } finally {
      setPostsLoadingMore(false);
    }
  };

  const toggleLike = async (post) => {
    if (!account || !token) {
      navigate("/signin", { state: { from: canonicalPath } });
      return;
    }
    if (group?.membershipStatus !== "active") {
      setActionError("Join this group to like posts.");
      return;
    }
    try {
      const res = await groupsApi.toggleReaction(group.slug, post.id, token);
      const data = res?.data ?? res;
      setPosts((current) =>
        current.map((item) =>
          item.id === post.id
            ? {
                ...item,
                likedByMe: Boolean(data?.liked),
                reactionCount: Number(data?.reactionCount) || 0,
              }
            : item
        )
      );
    } catch (err) {
      setActionError(err?.message || "Couldn't update your reaction.");
    }
  };

  const deletePost = async (post) => {
    if (!group) return;
    try {
      await groupsApi.deletePost(group.slug, post.id, token);
      setPosts((current) => current.filter((item) => item.id !== post.id));
      setGroup((current) =>
        current
          ? { ...current, postCount: Math.max(0, (current.postCount || 1) - 1) }
          : current
      );
      setNotice("Post deleted.");
    } catch (err) {
      setActionError(err?.message || "Couldn't delete this post.");
    }
  };

  const approvePost = async (post) => {
    if (!group) return;
    try {
      await groupsApi.approvePost(group.slug, post.id, token);
      setPosts((current) =>
        current.map((item) =>
          item.id === post.id
            ? { ...item, status: "published", canApprove: false, canPin: true }
            : item
        )
      );
      setGroup((current) =>
        current
          ? {
              ...current,
              postCount: (current.postCount || 0) + 1,
              pendingPostCount: Math.max(0, (current.pendingPostCount || 1) - 1),
            }
          : current
      );
      setNotice("Post approved and published.");
    } catch (err) {
      setActionError(err?.message || "Couldn't approve this post.");
    }
  };

  const rejectPost = async (post) => {
    if (!group) return;
    try {
      await groupsApi.rejectPost(group.slug, post.id, token);
      setPosts((current) => current.filter((item) => item.id !== post.id));
      setGroup((current) =>
        current
          ? {
              ...current,
              pendingPostCount: Math.max(0, (current.pendingPostCount || 1) - 1),
            }
          : current
      );
      setNotice("Post rejected.");
    } catch (err) {
      setActionError(err?.message || "Couldn't reject this post.");
    }
  };

  const pinPost = async (post) => {
    if (!group) return;
    const nextPinned = !post.isPinned;
    try {
      await groupsApi.pinPost(group.slug, post.id, nextPinned, token);
      setPosts((current) => {
        const updated = current.map((item) =>
          item.id === post.id
            ? { ...item, isPinned: nextPinned }
            : nextPinned
              ? { ...item, isPinned: false }
              : item
        );
        return [...updated].sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
      });
      setNotice(nextPinned ? "Post pinned." : "Post unpinned.");
    } catch (err) {
      setActionError(err?.message || "Couldn't update pin.");
    }
  };

  const handleDeleteGroup = async () => {
    if (!group || actionBusy) return;
    setActionBusy(true);
    setActionError("");
    try {
      await groupsApi.remove(group.slug, token);
      navigate("/groups", { replace: true });
    } catch (err) {
      setActionError(err?.message || "Couldn't delete this group.");
      setDeleteConfirm(false);
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <>
        <Header />
        <main className="container groups-page">
          <PageLoader label="Loading group…" />
        </main>
      </>
    );
  }

  if (error || !group) {
    return (
      <>
        <Header />
        <main className="container groups-page">
          <section className="group-empty-card">
            <h1>Group not found</h1>
            <p className="muted">{error || "This group doesn't exist."}</p>
            <div className="group-empty-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                Try again
              </button>
              <Link to="/groups" className="btn btn-primary">
                Browse groups
              </Link>
            </div>
          </section>
        </main>
      </>
    );
  }

  const isPrivate = group.privacy === "private";
  const isActiveMember = group.membershipStatus === "active";
  const isPending = group.membershipStatus === "pending";
  const isOwner = group.myRole === "owner";
  const isAdmin = isOwner || group.myRole === "admin";
  const cover = getGroupCoverUrl(group.coverUrl, 1400);
  const owner = group.owner;
  const ownerName = owner?.displayName || owner?.username || "anyBlog member";

  return (
    <>
      <Header>
        <Link to="/groups" className="btn btn-ghost btn-sm">
          All groups
        </Link>
      </Header>

      <main className="container group-detail-page">
        <section className="group-hero">
          <div className="group-hero-cover">
            {cover ? (
              <img
                src={cover}
                alt={`${group.name} cover`}
                decoding="async"
                fetchPriority="high"
              />
            ) : (
              <span className="group-hero-cover-fallback" aria-hidden="true">
                <Users size={48} />
              </span>
            )}
          </div>

          <div className="group-hero-body">
            <div className="group-hero-main">
              <div className="group-hero-badges">
                <span className={`group-privacy-badge ${isPrivate ? "is-private" : ""}`}>
                  {isPrivate ? (
                    <Lock size={12} aria-hidden="true" />
                  ) : (
                    <Globe2 size={12} aria-hidden="true" />
                  )}
                  {GROUP_PRIVACY_LABEL[group.privacy] || "Group"}
                </span>
                {isActiveMember && group.myRole !== "member" && (
                  <span className={`group-role-badge role-${group.myRole}`}>
                    <Shield size={12} aria-hidden="true" />
                    {group.myRole === "owner"
                      ? "Owner"
                      : group.myRole === "admin"
                        ? "Admin"
                        : "Moderator"}
                  </span>
                )}
                <span className="group-role-badge">
                  {GROUP_CATEGORY_LABEL[group.category] || "General"}
                </span>
              </div>
              <h1>{group.name}</h1>
              <p className="group-hero-description">
                {group.description || "No description has been added yet."}
              </p>
              <div className="group-hero-meta">
                {owner?.username && (
                  <Link to={`/user/${encodeURIComponent(owner.username)}`} className="group-owner-link">
                    <img
                      src={getAvatarUrl(owner, 96)}
                      alt=""
                      className="group-avatar group-avatar-sm"
                      loading="lazy"
                      decoding="async"
                    />
                    <span>
                      Created by <strong>{ownerName}</strong>
                    </span>
                  </Link>
                )}
                <span>
                  <Users size={15} aria-hidden="true" />
                  {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
                </span>
                <span>
                  <Clock size={15} aria-hidden="true" />
                  {group.postCount} {group.postCount === 1 ? "post" : "posts"}
                </span>
              </div>
            </div>

            <div className="group-hero-actions">
              {isActiveMember ? (
                isOwner ? (
                  <span className="group-owner-note">You own this group</span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleMembership}
                    disabled={actionBusy}
                  >
                    {actionBusy ? "Please wait…" : "Leave group"}
                  </button>
                )
              ) : isPending ? (
                <>
                  <span className="group-pending-pill">Request pending</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleMembership}
                    disabled={actionBusy}
                  >
                    {actionBusy ? "Please wait…" : "Cancel request"}
                  </button>
                </>
              ) : account ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleMembership}
                  disabled={actionBusy}
                >
                  <Plus size={16} aria-hidden="true" />
                  {actionBusy
                    ? "Please wait…"
                    : isPrivate
                      ? "Request to join"
                      : "Join group"}
                </button>
              ) : (
                <Link
                  to="/signin"
                  state={{ from: canonicalPath }}
                  className="btn btn-primary"
                >
                  <Plus size={16} aria-hidden="true" />
                  {isPrivate ? "Sign in to request" : "Sign in to join"}
                </Link>
              )}

              {isActiveMember && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setInviteOpen(true)}
                >
                  <UserPlus size={15} aria-hidden="true" />
                  Invite
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditOpen(true)}
                >
                  <Pencil size={15} aria-hidden="true" />
                  Edit group
                </button>
              )}
              {isOwner && (
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  onClick={() => setDeleteConfirm(true)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Delete
                </button>
              )}
            </div>
          </div>
        </section>

        {actionError && (
          <p className="alert alert-error" role="alert">
            {actionError}
          </p>
        )}
        {notice && (
          <p className="alert alert-success" role="status">
            {notice}
          </p>
        )}

        {!group.canViewContent ? (
          <section className="group-locked-card">
            <span className="group-locked-icon" aria-hidden="true">
              <Lock size={26} />
            </span>
            <h2>This group is private</h2>
            <p className="muted">
              Only members can see posts, comments, and the member list. Request
              to join and an admin will review your request.
            </p>
            {isPending && <span className="group-pending-pill">Request pending</span>}
          </section>
        ) : (
          <>
            <div className="group-detail-tabs" role="tablist" aria-label="Group sections">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "posts"}
                className={`groups-tab ${tab === "posts" ? "active" : ""}`}
                onClick={() => setTab("posts")}
              >
                Posts
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "members"}
                className={`groups-tab ${tab === "members" ? "active" : ""}`}
                onClick={() => setTab("members")}
              >
                Members
                {isAdmin &&
                  (group.pendingRequestCount > 0 || group.pendingPostCount > 0) && (
                    <span className="group-tab-count">
                      {(group.pendingRequestCount || 0) +
                        (group.pendingPostCount || 0)}
                    </span>
                  )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "about"}
                className={`groups-tab ${tab === "about" ? "active" : ""}`}
                onClick={() => setTab("about")}
              >
                About
              </button>
            </div>

            {tab === "members" ? (
              <section className="group-panel">
                <GroupMembersPanel
                  slug={group.slug}
                  group={group}
                  token={token}
                  onGroupUpdate={(next) => setGroup(next)}
                />
              </section>
            ) : tab === "about" ? (
              <section className="group-panel group-about-panel">
                <div className="group-about-block">
                  <h2>About this group</h2>
                  <p className="group-about-text">
                    {group.description || "No description has been added yet."}
                  </p>
                  <dl className="group-about-facts">
                    <div>
                      <dt>Category</dt>
                      <dd>{GROUP_CATEGORY_LABEL[group.category] || "General"}</dd>
                    </div>
                    <div>
                      <dt>Privacy</dt>
                      <dd>{GROUP_PRIVACY_LABEL[group.privacy] || "Public group"}</dd>
                    </div>
                    <div>
                      <dt>Members</dt>
                      <dd>{group.memberCount}</dd>
                    </div>
                    <div>
                      <dt>Posts</dt>
                      <dd>{group.postCount}</dd>
                    </div>
                    <div>
                      <dt>Post approval</dt>
                      <dd>
                        {group.requirePostApproval
                          ? "Admins review new posts"
                          : "Posts publish instantly"}
                      </dd>
                    </div>
                    <div>
                      <dt>Who can post</dt>
                      <dd>
                        {group.allowMemberPosts
                          ? "All members"
                          : "Admins only"}
                      </dd>
                    </div>
                  </dl>
                </div>
                {group.rules && (
                  <div className="group-about-block">
                    <h2>Group rules</h2>
                    <p className="group-about-text group-about-rules">
                      {group.rules}
                    </p>
                  </div>
                )}
              </section>
            ) : (
              <div className="group-posts-column">
                {isActiveMember ? (
                  group.canPost ? (
                    <form className="group-composer" onSubmit={submitPost}>
                      <img
                        src={getAvatarUrl(account, 128)}
                        alt=""
                        className="group-avatar"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="group-composer-main">
                        <MarkdownCommentEditor
                          rows={3}
                          value={composer}
                          onChange={(event) => setComposer(event.target.value)}
                          placeholder={`Share something with ${group.name}… Markdown supported`}
                          ariaLabel="Write a group post"
                          disabled={posting}
                          maxLength={5000}
                          onKeyDown={(event) => {
                            if (
                              event.key === "Enter" &&
                              (event.ctrlKey || event.metaKey)
                            ) {
                              submitPost(event);
                            }
                          }}
                        />
                        {postMediaPreview && (
                          <div className="group-composer-image">
                            {postMediaType === "video" ? (
                              <video src={postMediaPreview} controls />
                            ) : (
                              <img
                                src={postMediaPreview}
                                alt="Selected attachment"
                              />
                            )}
                            <button
                              type="button"
                              className="group-icon-btn group-icon-btn-sm"
                              onClick={clearPostMedia}
                              disabled={posting}
                              aria-label="Remove attachment"
                            >
                              <X size={15} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                        {group.requirePostApproval &&
                          group.myRole === "member" && (
                            <p className="group-muted-note">
                              New posts are reviewed by admins before publishing.
                            </p>
                          )}
                        <div className="group-composer-foot">
                          <div className="group-composer-tools">
                            <label
                              className="group-attach-btn"
                              htmlFor="group-post-media-input"
                              title="Add a photo or video"
                            >
                              <ImagePlus size={16} aria-hidden="true" />
                              <span>Photo / Video</span>
                            </label>
                            <input
                              id="group-post-media-input"
                              type="file"
                              accept="image/*,video/*"
                              hidden
                              disabled={posting}
                              onChange={(event) => {
                                pickPostMedia(event.target.files?.[0]);
                                event.target.value = "";
                              }}
                            />
                            <span className="group-muted-note">
                              Markdown supported · {composer.length}/5000
                            </span>
                          </div>
                          <button
                            type="submit"
                            className="btn btn-primary btn-sm"
                            disabled={
                              posting ||
                              uploadingMedia ||
                              (!composer.trim() && !postMediaFile)
                            }
                          >
                            <Send size={14} aria-hidden="true" />
                            {uploadingMedia
                              ? "Uploading…"
                              : posting
                                ? "Posting…"
                                : "Post"}
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <div className="group-join-prompt">
                      <p className="muted">
                        Only group admins can create posts right now, but you can
                        still react and comment.
                      </p>
                    </div>
                  )
                ) : (
                  <div className="group-join-prompt">
                    <p className="muted">
                      {isPending
                        ? "Your join request is pending approval. You can join the conversation once approved."
                        : "Join this group to create posts, comment, and react."}
                    </p>
                    {!isPending && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleMembership}
                        disabled={actionBusy}
                      >
                        {isPrivate ? "Request to join" : "Join group"}
                      </button>
                    )}
                  </div>
                )}

                {postsLoading ? (
                  <div className="group-post-skeletons" aria-hidden="true">
                    {Array.from({ length: 3 }, (_, index) => (
                      <div key={index} className="group-post-card group-post-skeleton">
                        <div className="group-skeleton-line short" />
                        <div className="group-skeleton-line" />
                        <div className="group-skeleton-line" />
                      </div>
                    ))}
                  </div>
                ) : postsError ? (
                  <div className="group-error-row">
                    <p className="alert alert-error">{postsError}</p>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPostsReloadKey((value) => value + 1)}
                    >
                      Try again
                    </button>
                  </div>
                ) : posts.length === 0 ? (
                  <section className="group-empty-card group-empty-compact">
                    <h2>No posts yet</h2>
                    <p className="muted">
                      {isActiveMember
                        ? "Be the first to share something with the group."
                        : "No one has posted in this group yet."}
                    </p>
                  </section>
                ) : (
                  <>
                    <div className="group-post-list">
                      {posts.map((post) => (
                        <GroupPostCard
                          key={post.id}
                          slug={group.slug}
                          post={post}
                          account={account}
                          token={token}
                          canInteract={isActiveMember}
                          onToggleLike={toggleLike}
                          onDelete={deletePost}
                          onApprove={approvePost}
                          onReject={rejectPost}
                          onPin={pinPost}
                          onCommentDelta={(delta) =>
                            setPosts((current) =>
                              current.map((item) =>
                                item.id === post.id
                                  ? {
                                      ...item,
                                      commentCount: Math.max(
                                        0,
                                        (item.commentCount || 0) + delta
                                      ),
                                    }
                                  : item
                              )
                            )
                          }
                        />
                      ))}
                    </div>
                    {postsHasMore && (
                      <div className="groups-load-more">
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={loadMorePosts}
                          disabled={postsLoadingMore}
                        >
                          {postsLoadingMore ? "Loading more…" : "Load more posts"}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {cropperState && (
        <Suspense fallback={null}>
          <ImageCropper
            key={cropperState.previewUrl}
            src={cropperState.previewUrl}
            title="Crop post image"
            aspectRatio={POST_IMAGE_ASPECT_RATIO}
            onSave={(cropPosition) => {
              setPostMediaFile(cropperState.file);
              setPostMediaType("image");
              setPostMediaPreview(cropperState.previewUrl);
              setPostMediaCrop(cropPosition);
              setCropperState(null);
            }}
            onCancel={() => {
              URL.revokeObjectURL(cropperState.previewUrl);
              setCropperState(null);
            }}
          />
        </Suspense>
      )}

      {inviteOpen && (
        <GroupInviteModal
          slug={group.slug}
          groupName={group.name}
          token={token}
          onClose={() => setInviteOpen(false)}
          onInvited={(count) => {
            setInviteOpen(false);
            setNotice(
              count > 0
                ? `${count} ${count === 1 ? "invitation" : "invitations"} sent.`
                : "No new invitations were sent."
            );
          }}
        />
      )}

      {editOpen && (
        <GroupFormModal
          mode="edit"
          group={group}
          token={token}
          onClose={() => setEditOpen(false)}
          onSaved={(next) => {
            if (next) setGroup(next);
            setEditOpen(false);
            setNotice("Group updated.");
          }}
        />
      )}

      {deleteConfirm && (
        <GroupModalShell
          title="Delete group?"
          onClose={() => setDeleteConfirm(false)}
          busy={actionBusy}
        >
          <div className="group-confirm">
            <p className="muted">
              This permanently deletes <strong>{group.name}</strong>, its posts,
              comments, and member list. This cannot be undone.
            </p>
            <div className="group-confirm-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDeleteConfirm(false)}
                disabled={actionBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleDeleteGroup}
                disabled={actionBusy}
              >
                {actionBusy ? "Deleting…" : "Delete group"}
              </button>
            </div>
          </div>
        </GroupModalShell>
      )}
    </>
  );
}
