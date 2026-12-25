import { useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Award,
  Bookmark,
  BookmarkCheck,
  Eye,
  EyeOff,
  MessageCircle,
  //Repeat2,
  Share,
  Users,
} from "lucide-react";

import FollowButton from "../../../Components/FollowButton.jsx";
import MediaGallery from "../../../Components/MediaGallery.jsx";
import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import { postApi } from "../../../api/posts.js";
import {
  getPostThemeClass,
  hasCustomPostTheme,
} from "../../../postThemes.js";
import Highlight from "./Highlight.jsx";
import MoreMenu from "./MoreMenu.jsx";
import ReactButton from "./ReactButton.jsx";
import VoteRail from "./VoteRail.jsx";
import { FEED_LINK_STATE } from "../constants.js";

import {
  authorKey,
  authorName,
  formatDate,
  getAvatarUrl,
  getAwardTier,
  getPublicPostUrl,
  getPublicProfileUrl,
  getTags,
  getTimestamp,
  readingTime,
} from "../utils.js";

const SEE_MORE_CHAR_THRESHOLD = 480;

export default function PostCard({
  post,
  account,
  token,
  searchQuery,
  isActive,
  isRead,
  isSaved,
  isHidden,
  isMuted,
  featured,
  onSelect,
  onNeedAuth,
  onMarkRead,
  onToggleSaved,
  onHide,
  onUnhide,
  onMute,
  onUnmute,
  onCopyLink,
  onShare,
  onBlock,
  onTagClick,
  onFollowingChange,
  onReactionChange,
  onVoteChange,
  badges,
  extraActions,
}) {
  const navigate = useNavigate();
  const id = String(post.id);
  const author = post.author;
  const groupSlug = post.group?.slug || post.groupSlug || "";
  const isGroupPost = Boolean(groupSlug);
  const key = authorKey(post);
  const name = authorName(post);
  const isOwnAuthor = Boolean(
    account &&
      ((account.id && author?.id && String(account.id) === String(author.id)) ||
        (account.username &&
          author?.username &&
          account.username.trim().toLowerCase() ===
            author.username.trim().toLowerCase()))
  );

  const profileUrl = getPublicProfileUrl(author);
  const postUrl = getPublicPostUrl(post);

  const tags = getTags(post).slice(0, 4);
  const taggedUsers = Array.isArray(post.taggedUsers)
    ? post.taggedUsers.filter((person) => person?.username)
    : [];
  const rawMediaItems = Array.isArray(post.media)
    ? post.media.filter((item) => item?.url)
    : [
        ...(post.videoUrl ? [{ type: "video", url: post.videoUrl }] : []),
        ...(post.imageUrl ? [{ type: "image", url: post.imageUrl }] : []),
      ];
  const mediaItems = post.coverUrl
    ? [
        { id: "cover", type: "photo", url: post.coverUrl },
        ...rawMediaItems.filter((item) => item?.url !== post.coverUrl),
      ]
    : rawMediaItems;
  const commentCount = Number(post.commentCount ?? 0);
  const award = getAwardTier(post);
  const minutes = readingTime(post);
  const themeSurfaceClass = hasCustomPostTheme(post.theme)
    ? `post-theme-surface ${getPostThemeClass(post.theme)}`
    : "";

  const [isNew] = useState(
    () => Date.now() - getTimestamp(post.createdAt) < 86_400_000
  );

  // Long-post expansion
  const [expanded, setExpanded] = useState(false);
  const [loadedBody, setLoadedBody] = useState("");
  const [loadingFull, setLoadingFull] = useState(false);
  const [loadError, setLoadError] = useState("");
  const cardRef = useRef(null);
  const cardTopBeforeToggle = useRef(null);
  const shouldReturnToCardTop = useRef(false);

  useLayoutEffect(() => {
    const previousTop = cardTopBeforeToggle.current;
    const card = cardRef.current;
    if (previousTop === null || !card) return;

    const cardTop = card.getBoundingClientRect().top;
    if (shouldReturnToCardTop.current) {
      const headerBottom =
        document.querySelector(".topbar")?.getBoundingClientRect().bottom ?? 0;
      const targetTop = Math.max(0, headerBottom) + 12;
      window.scrollBy({ top: cardTop - targetTop, behavior: "instant" });
    } else {
      const topDifference = cardTop - previousTop;
      if (topDifference !== 0) {
        window.scrollBy({ top: topDifference, behavior: "instant" });
      }
    }

    cardTopBeforeToggle.current = null;
    shouldReturnToCardTop.current = false;
  }, [expanded]);

  const contentBody = String(post.content ?? "").trim();
  const excerptBody = String(post.excerpt ?? contentBody).trim();
  const fullBody = loadedBody || contentBody;
  const hasFullBody = Boolean(fullBody);
  const previewBody = excerptBody || fullBody;
  const displayBody = expanded && fullBody ? fullBody : previewBody;
  const previewLength = previewBody.replace(/\s+/g, " ").length;
  const canViewMore =
    previewLength > SEE_MORE_CHAR_THRESHOLD || Boolean(post.isTruncated);
  const isLongPost = (canViewMore || expanded) && hasFullBody;

  const stopCardClick = (event) => event.stopPropagation();

  const handleCardClick = () => {
    onSelect?.(id);
    if (isGroupPost && postUrl) {
      navigate(postUrl, { state: FEED_LINK_STATE });
    }
  };

  const handleMarkdownClick = (event) => {
    if (event.target instanceof Element && event.target.closest("a")) {
      event.stopPropagation();
    }
  };

  const toggleExpanded = async (event) => {
    event.stopPropagation();
    event.preventDefault();

    if (expanded) {
      cardTopBeforeToggle.current =
        cardRef.current?.getBoundingClientRect().top ?? null;
      shouldReturnToCardTop.current = true;
      setExpanded(false);
      return;
    }

    if (hasFullBody) {
      cardTopBeforeToggle.current =
        cardRef.current?.getBoundingClientRect().top ?? null;
      shouldReturnToCardTop.current = false;
      setExpanded(true);
      return;
    }

    setLoadingFull(true);
    setLoadError("");

    try {
      const response = await postApi.getPost(id, token);
      const full = String(response?.data?.content ?? "").trim();
      if (!full) throw new Error("empty story");

      cardTopBeforeToggle.current =
        cardRef.current?.getBoundingClientRect().top ?? null;
      shouldReturnToCardTop.current = false;
      setLoadedBody(full);
      setExpanded(true);
    } catch {
      setLoadError("Couldn't load the full story. Try again.");
    } finally {
      setLoadingFull(false);
    }
  };

  return (
    <article
      ref={cardRef}
      id={`post-${id}`}
      className={[
        "post-card",
        isActive && "kbd-active",
        isRead && "is-read",
        (isHidden || isMuted) && "is-hidden",
        featured && "featured",
        isLongPost && "has-long-body",
        expanded && "is-expanded",
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={handleCardClick}
    >
      <div className="post-card-inner">
        <div className="post-avatar-col">
          {profileUrl ? (
            <Link
              to={profileUrl}
              className="post-avatar-link"
              onClick={stopCardClick}
              aria-label={`Visit ${name}'s profile`}
            >
              <img
                src={getAvatarUrl(author)}
                alt=""
                className="post-avatar"
                loading="lazy"
              />
            </Link>
          ) : (
            <img
              src={getAvatarUrl(author)}
              alt=""
              className="post-avatar"
              loading="lazy"
            />
          )}

          <div className="post-vote-wrap" onClick={stopCardClick}>
            <VoteRail
              key={`${id}:${account?.id ?? "guest"}`}
              post={post}
              account={account}
              token={token}
              onNeedAuth={onNeedAuth}
              onChange={(myVote, voteCount) =>
                onVoteChange?.(myVote, voteCount)
              }
            />
          </div>
        </div>

        <div className="post-main">
          <header className="post-head">
            <div className="post-head-left">
              {profileUrl ? (
                <Link
                  to={profileUrl}
                  className="post-author-name"
                  onClick={stopCardClick}
                >
                  {name}
                </Link>
              ) : (
                <span className="post-author-name">{name}</span>
              )}

              {author?.username &&
                (profileUrl ? (
                  <Link
                    to={profileUrl}
                    className="post-handle post-handle-link"
                    onClick={stopCardClick}
                  >
                    @{author.username}
                  </Link>
                ) : (
                  <span className="post-handle">@{author.username}</span>
                ))}

              <span className="post-meta-dot">·</span>

              <time
                className="post-time"
                dateTime={post.createdAt}
                title={new Date(
                  getTimestamp(post.createdAt)
                ).toLocaleString()}
              >
                {formatDate(post.createdAt)}
              </time>

              {isNew && <span className="post-new-badge">NEW</span>}

              {isGroupPost && (
                <Link
                  to={`/groups/${encodeURIComponent(groupSlug)}`}
                  className="post-group-chip"
                  onClick={stopCardClick}
                >
                  <Users size={12} aria-hidden="true" />
                  {post.group?.name || "Group"}
                </Link>
              )}

              {award && (
                <span
                  className={`award award-${award}`}
                  title={`${award} tier`}
                >
                  <Award size={14} />
                </span>
              )}

              {badges}
            </div>

            <div className="post-head-right" onClick={stopCardClick}>
              {author?.username && !isGroupPost && (
                <FollowButton
                  userId={author.id}
                  username={author.username}
                  account={account}
                  token={token}
                  onNeedAuth={onNeedAuth}
                  onFollowingChange={onFollowingChange}
                  initialIsFollowing={
                    author?.relationship?.isFollowing ??
                    author?.isFollowing
                  }
                  initialFollowersCount={
                    author?.stats?.followersCount ??
                    author?.followersCount
                  }
                  className="post-follow-btn"
                />
              )}

              <MoreMenu
                post={post}
                canMute={!isGroupPost && key !== "" && !isMuted}
                canBlock={
                  !isGroupPost &&
                  key !== "" &&
                  Boolean(author?.id) &&
                  !isOwnAuthor
                }
                onCopy={() => onCopyLink(post)}
                onMute={() => onMute(key, name)}
                onBlock={() => onBlock?.(post)}
              />
            </div>
          </header>

          {(isHidden || isMuted) && (
            <div className="post-status">
              <EyeOff size={13} />
              {isMuted ? "Writer muted" : "Story hidden"}
            </div>
          )}

          <div className={`post-text ${themeSurfaceClass}`.trim()}>
            {(!isGroupPost || post.title) && (
              <Link
                to={postUrl || "/"}
                state={FEED_LINK_STATE}
                className="post-title-link"
                onClick={() => onMarkRead(id)}
              >
                <h2 className="post-title">
                  <Highlight
                    text={post.title || "Untitled story"}
                    query={searchQuery}
                  />
                </h2>
              </Link>
            )}

            <div
              className={`post-excerpt ${
                canViewMore && !expanded ? "is-clampable" : ""
              } ${expanded ? "is-expanded" : ""}`}
            >
              <MarkdownContent
                content={displayBody}
                searchQuery={searchQuery}
                onClick={handleMarkdownClick}
              />
            </div>

            {(canViewMore || expanded) && (
              <button
                type="button"
                className="post-see-more"
                onClick={toggleExpanded}
                disabled={loadingFull}
                aria-expanded={expanded}
                aria-busy={loadingFull}
                aria-label={
                  loadingFull
                    ? "Loading full story"
                    : expanded
                      ? "See less content"
                      : "See more content"
                }
              >
                {loadingFull
                  ? "Loading story…"
                  : expanded
                    ? "See less"
                    : "See more"}
              </button>
            )}

            {loadError && (
              <p className="post-expand-error" role="status">
                {loadError}
              </p>
            )}
          </div>

          {tags.length > 0 && (
            <div className="post-tags">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="post-tag"
                  onClick={(event) => {
                    stopCardClick(event);
                    onTagClick(tag);
                  }}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          {taggedUsers.length > 0 && (
            <div className="post-people-tags" aria-label="Tagged people">
              <span className="post-people-label">With</span>
              {taggedUsers.map((person) => {
                const label = person.displayName || person.username;
                const url = getPublicProfileUrl(person);
                const personKey = String(person.id || person.username);

                return url ? (
                  <Link
                    key={personKey}
                    to={url}
                    className="post-person-tag"
                    onClick={stopCardClick}
                  >
                    <img
                      src={getAvatarUrl(person)}
                      alt=""
                      className="post-person-avatar"
                      loading="lazy"
                    />
                    {label}
                  </Link>
                ) : (
                  <span key={personKey} className="post-person-tag">
                    <img
                      src={getAvatarUrl(person)}
                      alt=""
                      className="post-person-avatar"
                      loading="lazy"
                    />
                    {label}
                  </span>
                );
              })}
            </div>
          )}

          {mediaItems.length > 0 && (
            <MediaGallery
              media={mediaItems}
              title={post.title || "Story"}
              label="Story media"
              variant="feed"
              onMediaClick={() => onMarkRead(id)}
            />
          )}

          <footer className="post-actions" onClick={stopCardClick}>
            <div className="post-actions-primary">
              <ReactButton
                key={`${id}:${account?.id ?? "guest"}`}
                post={post}
                account={account}
                token={token}
                onNeedAuth={onNeedAuth}
                onChange={onReactionChange}
                variant="tweet"
              />

              <Link
                to={postUrl ? `${postUrl}#comments` : "/"}
                state={FEED_LINK_STATE}
                className="post-action"
                aria-label="Reply"
                title="Reply"
              >
                <MessageCircle />
                <span>{commentCount > 0 ? commentCount : ""}</span>
              </Link>

              <button
                type="button"
                className="post-action"
                onClick={() => onShare(post)}
                aria-label="Share link"
                title="Share link"
              >
                <Share />
              </button>
            </div>

            <div className="post-actions-secondary">
              {extraActions}

              <span className="post-read-time">{minutes} min read</span>

              {!isGroupPost && isHidden && (
                <button
                  type="button"
                  className="post-action post-action-unhide"
                  onClick={() => onUnhide(id)}
                  aria-label="Show this story again"
                  title="Show this story again"
                >
                  <Eye />
                </button>
              )}

              {!isGroupPost && isMuted && (
                <button
                  type="button"
                  className="post-action post-action-unhide"
                  onClick={() => onUnmute(key)}
                  aria-label={`Show stories from ${name} again`}
                  title={`Show stories from ${name} again`}
                >
                  <Eye />
                </button>
              )}

              {!isGroupPost && !isHidden && !isMuted && (
                <button
                  type="button"
                  className="post-action post-action-hide"
                  onClick={() => onHide(id)}
                  aria-label="Hide story"
                  title="Hide story"
                >
                  <EyeOff />
                </button>
              )}

              {!isGroupPost && (
                <button
                  type="button"
                  className={`post-action post-action-save ${
                    isSaved ? "is-saved" : ""
                  }`}
                  onClick={() => onToggleSaved(id)}
                  aria-pressed={isSaved}
                  aria-label={
                    isSaved
                      ? "Remove from reading list"
                      : "Add to reading list"
                  }
                  title="Reading list"
                >
                  {isSaved ? <BookmarkCheck /> : <Bookmark />}
                </button>
              )}
            </div>
          </footer>
        </div>
      </div>

    </article>
  );
}