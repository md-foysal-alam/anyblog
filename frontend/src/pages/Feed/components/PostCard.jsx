import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  Bookmark,
  BookmarkCheck,
  Eye,
  EyeOff,
  MessageCircle,
  Repeat2,
  Share,
} from "lucide-react";

import FollowButton from "../../../Components/FollowButton.jsx";
import ImageCarousel from "../../../Components/ImageCarousel.jsx";
import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import Highlight from "./Highlight.jsx";
import MoreMenu from "./MoreMenu.jsx";
import ReactButton from "./ReactButton.jsx";
import VoteRail from "./VoteRail.jsx";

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

// Number of visual lines shown before clamping. Keep in sync with
// `max-height: calc(1.55em * N)` in Feed.css (`.post-excerpt.is-clampable`).
const CLAMP_LINES = 4;
const CLAMP_LINE_HEIGHT_EM = 1.55;
const CLAMP_MAX_HEIGHT = `${CLAMP_LINE_HEIGHT_EM * CLAMP_LINES}em`;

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
  onTagClick,
  onFollowingChange,
}) {
  const id = String(post.id);
  const author = post.author;
  const key = authorKey(post);
  const name = authorName(post);

  const profileUrl = getPublicProfileUrl(author);
  const postUrl = getPublicPostUrl(post);

  const tags = getTags(post).slice(0, 4);
  const mediaItems = Array.isArray(post.media)
    ? post.media.filter((item) => item?.url)
    : [];
  const commentCount = Number(post.commentCount ?? 0);
  const award = getAwardTier(post);
  const minutes = readingTime(post.content);

  const isNew = Date.now() - getTimestamp(post.createdAt) < 86_400_000;

  // ── Long-post expansion state (per card) ─────────────────
  const [expanded, setExpanded] = useState(false);
  // Start assumed "overflowing" so the button renders until measured.
  // First paint is corrected by useLayoutEffect before the browser
  // paints, so users never see a flash.
  const [canExpand, setCanExpand] = useState(true);
  const excerptRef = useRef(null);

  const fullBody = String(post.content ?? "").trim();

  // Reset expansion whenever the post identity changes. The parent
  // should also use key={post.id} on <PostCard>; this is belt-and-
  // suspenders for reused instances.
  useLayoutEffect(() => {
    setExpanded(false);
  }, [post.id]);

  // Measure real overflow. We temporarily apply the clamp styles
  // inline so we get a truthful scrollHeight > clientHeight check
  // regardless of the current class state.
  useLayoutEffect(() => {
    if (expanded) return; // nothing to measure while expanded
    const el = excerptRef.current;
    if (!el) return;

    const prevMaxHeight = el.style.maxHeight;
    const prevOverflow = el.style.overflow;

    el.style.maxHeight = CLAMP_MAX_HEIGHT;
    el.style.overflow = "hidden";

    // +1 tolerance for sub-pixel rounding across browsers.
    const overflowing = el.scrollHeight > el.clientHeight + 1;
    setCanExpand(overflowing);

    el.style.maxHeight = prevMaxHeight;
    el.style.overflow = prevOverflow;
  }, [expanded, fullBody, searchQuery]);

  // Optional safety net: re-measure if the container is resized
  // (responsive breakpoints, font load, image inside markdown, etc.).
  // Uncomment if you observe stale state after viewport changes.
  //
  // useEffect(() => {
  //   if (expanded) return;
  //   const el = excerptRef.current;
  //   if (!el || typeof ResizeObserver === "undefined") return;
  //   const ro = new ResizeObserver(() => {
  //     const prevMaxHeight = el.style.maxHeight;
  //     const prevOverflow = el.style.overflow;
  //     el.style.maxHeight = CLAMP_MAX_HEIGHT;
  //     el.style.overflow = "hidden";
  //     setCanExpand(el.scrollHeight > el.clientHeight + 1);
  //     el.style.maxHeight = prevMaxHeight;
  //     el.style.overflow = prevOverflow;
  //   });
  //   ro.observe(el);
  //   return () => ro.disconnect();
  // }, [expanded]);

  const shouldClamp = !expanded && canExpand;

  const stopCardClick = (event) => {
    event.stopPropagation();
  };

  const handleMarkdownClick = (event) => {
    if (event.target instanceof Element && event.target.closest("a")) {
      event.stopPropagation();
    }
  };

  const toggleExpanded = (event) => {
    event.stopPropagation();
    setExpanded((value) => !value);
  };

  return (
    <article
      id={`post-${id}`}
      className={[
        "post-card",
        isActive && "kbd-active",
        isRead && "is-read",
        (isHidden || isMuted) && "is-hidden",
        featured && "featured",
        expanded && "is-expanded",
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={() => onSelect(id)}
    >
      <div className="post-card-inner">
        {/* ---------- Left column: VoteRail + Avatar ---------- */}
        <div className="post-side-col">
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
          </div>
          <VoteRail
            key={`${id}:${account?.id ?? "guest"}`}
            post={post}
            account={account}
            token={token}
            onNeedAuth={onNeedAuth}
          />
        </div>

        {/* ---------- Main content column ---------- */}
        <div className="post-main">
          {/* Header line */}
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

              {author?.username && (
                <span className="post-handle">@{author.username}</span>
              )}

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

              {award && (
                <span
                  className={`award award-${award}`}
                  title={`${award} tier`}
                >
                  <Award size={14} />
                </span>
              )}
            </div>

            <div className="post-head-right" onClick={stopCardClick}>
              {author?.username && (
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
                canMute={key !== "" && !isMuted}
                onCopy={() => onCopyLink(post)}
                onMute={() => onMute(key, name)}
              />
            </div>
          </header>

          {/* Hidden / muted status */}
          {(isHidden || isMuted) && (
            <div className="post-status">
              <EyeOff size={13} />
              {isMuted ? "Writer muted" : "Story hidden"}
            </div>
          )}

          {/* Body text */}
          <div className="post-text">
            <Link
              to={postUrl || "/"}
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

            {/* Facebook-style expandable body */}
            <div
              ref={excerptRef}
              className={[
                "post-excerpt",
                shouldClamp && "is-clampable",
                expanded && "is-expanded",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <MarkdownContent
                content={fullBody}
                searchQuery={searchQuery}
                onClick={handleMarkdownClick}
              />
            </div>

            {canExpand && (
              <button
                type="button"
                className="post-see-more"
                onClick={toggleExpanded}
                aria-expanded={expanded}
              >
                {expanded ? "See less" : "See more"}
              </button>
            )}
          </div>

          {/* Tags */}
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

          {/* Cover image below text */}
          {mediaItems.length > 0 && (
            <ImageCarousel
              images={mediaItems}
              title={post.title || "Story"}
              label="Story media"
              variant="feed"
              href={postUrl || "/"}
              onImageClick={() => onMarkRead(id)}
            />
          )}

          {/* Action bar */}
          <footer className="post-actions" onClick={stopCardClick}>
            <ReactButton
              key={`${id}:${account?.id ?? "guest"}`}
              post={post}
              account={account}
              token={token}
              onNeedAuth={onNeedAuth}
              variant="tweet"
            />

            <Link
              to={postUrl ? `${postUrl}#comments` : "/"}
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
              aria-label="Share story"
              title="Share"
            >
              <Repeat2 />
            </button>

            <button
              type="button"
              className="post-action"
              onClick={() => onShare(post)}
              aria-label="Share link"
              title="Share link"
            >
              <Share />
            </button>

            <span className="post-read-time">{minutes} min</span>

            {isHidden && (
              <button
                type="button"
                className="post-action post-action-unhide"
                onClick={() => onUnhide(id)}
                title="Show this story again"
              >
                <Eye />
              </button>
            )}

            {isMuted && (
              <button
                type="button"
                className="post-action post-action-unhide"
                onClick={() => onUnmute(key)}
                title={`Show stories from ${name} again`}
              >
                <Eye />
              </button>
            )}

            {!isHidden && !isMuted && (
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
          </footer>
        </div>
      </div>
    </article>
  );
}