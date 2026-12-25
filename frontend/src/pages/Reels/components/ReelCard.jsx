import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bookmark,
  BookmarkCheck,
  Copy,
  Ellipsis,
  Eye,
  Flag,
  Heart,
  MessageCircle,
  Music,
  Pencil,
  Play,
  Share,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import FollowButton from "../../../Components/FollowButton.jsx";
import {
  getPlayableVideoUrl,
  getVideoPosterUrl,
} from "../../../api/mediaUrl.js";
import { buildProfilePath } from "../../../api/postUrl.js";
import { getAvatarUrl } from "../../../utils/avatar.js";
import { formatCount } from "../reelUtils.js";

function CaptionText({ caption }) {
  if (!caption) return null;
  const parts = String(caption).split(/(\s+|#[^\s#]+)/g);
  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith("#") && part.length > 1) {
          const tag = part.slice(1);
          return (
            <Link
              key={`${part}-${index}`}
              to={`/search?tag=${encodeURIComponent(tag)}`}
              className="reel-hashtag"
              onClick={(event) => event.stopPropagation()}
            >
              {part}
            </Link>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}

export default function ReelCard({
  reel,
  active,
  near = false,
  account,
  token,
  onNeedAuth,
  onReact,
  onSave,
  onShare,
  onCopyLink,
  onOpenComments,
  onEdit,
  onDelete,
  onView,
  onFollowingChange,
  onReport,
}) {
  const videoRef = useRef(null);
  const cardRef = useRef(null);
  const menuRef = useRef(null);
  const [src, setSrc] = useState(() =>
    getPlayableVideoUrl(reel.videoUrl, 1280)
  );
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [loading, setLoading] = useState(active);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [likedBurst, setLikedBurst] = useState(false);
  const burstTimerRef = useRef(null);
  const viewTimerRef = useRef(null);

  const poster =
    reel.thumbnailUrl || getVideoPosterUrl(reel.videoUrl, 900) || undefined;
  const profileUrl = buildProfilePath(reel.author?.username);
  const authorName =
    reel.author?.displayName || reel.author?.username || "Unknown author";
  const isOwn =
    Boolean(account && reel.authorId && String(account.id) === String(reel.authorId)) ||
    reel.canEdit === true;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    let cancelled = false;

    if (!active) {
      video.pause();
      window.clearTimeout(viewTimerRef.current);
      Promise.resolve().then(() => {
        if (cancelled) return;
        setPlaying(false);
        setLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    Promise.resolve().then(() => {
      if (!cancelled) setLoading(true);
    });
    video.currentTime = 0;
    const tryPlay = async () => {
      try {
        video.muted = muted;
        await video.play();
      } catch (error) {
        if (error?.name !== "NotAllowedError") return;
        try {
          video.muted = true;
          setMuted(true);
          await video.play();
        } catch {
          setPlaying(false);
          setLoading(false);
        }
      }
    };
    tryPlay();

    viewTimerRef.current = window.setTimeout(() => {
      onView?.(reel.id);
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(viewTimerRef.current);
    };
    // Only react to active/reel changes; muted is read at play start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reel.id, src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
  }, [muted]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (event) => {
      if (menuRef.current?.contains(event.target)) return;
      setMenuOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  useEffect(
    () => () => {
      window.clearTimeout(burstTimerRef.current);
      window.clearTimeout(viewTimerRef.current);
    },
    []
  );

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video || failed) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const handleDoubleClick = () => {
    if (!account || !token) {
      onNeedAuth?.();
      return;
    }
    if (!reel.likedByMe) {
      onReact?.(reel);
    }
    setLikedBurst(true);
    window.clearTimeout(burstTimerRef.current);
    burstTimerRef.current = window.setTimeout(() => setLikedBurst(false), 700);
  };

  const handleError = () => {
    if (!fallbackUsed && src !== reel.videoUrl) {
      setFallbackUsed(true);
      setSrc(reel.videoUrl);
      return;
    }
    setFailed(true);
    setLoading(false);
  };

  const requestAction = (action) => {
    if (!account || !token) {
      onNeedAuth?.();
      return;
    }
    action?.();
  };

  return (
    <section
      ref={cardRef}
      id={`reel-${reel.id}`}
      className={`reel-card${active ? " is-active" : ""}`}
      aria-label={`Reel by ${authorName}`}
      data-reel-id={reel.id}
    >
      <div className="reel-frame">
        {poster && (
          <div
            className="reel-ambient"
            aria-hidden="true"
            style={{
              backgroundImage: `url("${String(poster).replace(/"/g, '\\"')}")`,
            }}
          />
        )}
        <div
          className="reel-video-shell"
          onClick={togglePlay}
          onDoubleClick={handleDoubleClick}
          role="presentation"
        >
          {!failed ? (
            <video
              ref={videoRef}
              className="reel-video"
              src={src}
              poster={poster}
              playsInline
              loop
              muted={muted}
              preload={active ? "auto" : near ? "metadata" : "none"}
              onLoadStart={() => active && setLoading(true)}
              onLoadedData={() => setLoading(false)}
              onPlaying={() => {
                setLoading(false);
                setPlaying(true);
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onWaiting={() => setLoading(true)}
              onCanPlay={() => setLoading(false)}
              onTimeUpdate={(event) => {
                const video = event.currentTarget;
                if (video.duration > 0) {
                  setProgress((video.currentTime / video.duration) * 100);
                }
              }}
              onError={handleError}
            />
          ) : (
            <div className="reel-video-error">
              <p>This video could not be played.</p>
              <a href={reel.videoUrl} target="_blank" rel="noreferrer">
                Open video
              </a>
            </div>
          )}

          {loading && !failed && (
            <span className="reel-spinner" aria-label="Loading video" />
          )}

          {!playing && !loading && !failed && active && (
            <span className="reel-play-hint" aria-hidden="true">
              <Play size={44} fill="currentColor" />
            </span>
          )}

          {likedBurst && (
            <span className="reel-heart-burst" aria-hidden="true">
              <Heart size={96} fill="currentColor" />
            </span>
          )}

          <div className="reel-progress" aria-hidden="true">
            <span
              style={{ transform: `scaleX(${Math.min(1, Math.max(0, progress / 100))})` }}
            />
          </div>
        </div>

        <div className="reel-top-actions">
          <button
            type="button"
            className="reel-icon-btn"
            onClick={(event) => {
              event.stopPropagation();
              setMuted((value) => !value);
            }}
            aria-label={muted ? "Unmute video" : "Mute video"}
            title={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
        </div>

        <div className="reel-side-rail" onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            className={`reel-rail-btn${reel.likedByMe ? " is-liked" : ""}`}
            onClick={() => requestAction(() => onReact?.(reel))}
            aria-label={reel.likedByMe ? "Unlike reel" : "Like reel"}
            aria-pressed={Boolean(reel.likedByMe)}
          >
            <span className="reel-rail-icon">
              <Heart
                size={26}
                fill={reel.likedByMe ? "currentColor" : "none"}
              />
            </span>
            <span>{formatCount(reel.reactionCount)}</span>
          </button>

          <button
            type="button"
            className="reel-rail-btn"
            onClick={() => onOpenComments?.(reel)}
            aria-label="Open comments"
          >
            <span className="reel-rail-icon">
              <MessageCircle size={26} />
            </span>
            <span>{formatCount(reel.commentCount)}</span>
          </button>

          <button
            type="button"
            className="reel-rail-btn"
            onClick={() => onShare?.(reel)}
            aria-label="Share reel"
          >
            <span className="reel-rail-icon">
              <Share size={24} />
            </span>
            <span>{formatCount(reel.shareCount)}</span>
          </button>

          <button
            type="button"
            className={`reel-rail-btn${reel.savedByMe ? " is-saved" : ""}`}
            onClick={() => requestAction(() => onSave?.(reel))}
            aria-label={reel.savedByMe ? "Remove from saved" : "Save reel"}
            aria-pressed={Boolean(reel.savedByMe)}
          >
            <span className="reel-rail-icon">
              {reel.savedByMe ? (
                <BookmarkCheck size={24} />
              ) : (
                <Bookmark size={24} />
              )}
            </span>
            <span>{reel.savedByMe ? "Saved" : "Save"}</span>
          </button>

          <div className="reel-more-wrap" ref={menuRef}>
            <button
              type="button"
              className="reel-rail-btn"
              onClick={() => setMenuOpen((value) => !value)}
              aria-label="More reel options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <span className="reel-rail-icon">
                <Ellipsis size={24} />
              </span>
            </button>

            {menuOpen && (
              <div className="reel-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="reel-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onCopyLink?.(reel);
                  }}
                >
                  <Copy size={16} />
                  Copy link
                </button>
                {!isOwn && onReport && (
                  <button
                    type="button"
                    role="menuitem"
                    className="reel-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onReport(reel);
                    }}
                  >
                    <Flag size={16} />
                    Report reel
                  </button>
                )}
                {isOwn && (
                  <button
                    type="button"
                    role="menuitem"
                    className="reel-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit?.(reel);
                    }}
                  >
                    <Pencil size={16} />
                    Edit reel
                  </button>
                )}
                {isOwn && (
                  <button
                    type="button"
                    role="menuitem"
                    className="reel-menu-item danger"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete?.(reel);
                    }}
                  >
                    <Trash2 size={16} />
                    Delete reel
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="reel-info" onClick={(event) => event.stopPropagation()}>
          <div className="reel-author-row">
            {profileUrl ? (
              <Link to={profileUrl} className="reel-author-link">
                <img
                  src={getAvatarUrl(reel.author, 96)}
                  alt=""
                  className="reel-avatar"
                  loading="lazy"
                />
                <span className="reel-author-name">{authorName}</span>
              </Link>
            ) : (
              <span className="reel-author-link">
                <img
                  src={getAvatarUrl(reel.author, 96)}
                  alt=""
                  className="reel-avatar"
                />
                <span className="reel-author-name">{authorName}</span>
              </span>
            )}

            {!isOwn && reel.author?.username && (
              <FollowButton
                userId={reel.author?.id}
                username={reel.author.username}
                account={account}
                token={token}
                onNeedAuth={onNeedAuth}
                onFollowingChange={(following) =>
                  onFollowingChange?.(reel.authorId, following)
                }
                initialIsFollowing={Boolean(reel.isFollowing)}
                className="reel-follow-btn"
              />
            )}
          </div>

          {reel.caption && (
            <p className="reel-caption">
              <CaptionText caption={reel.caption} />
            </p>
          )}

          <div className="reel-meta">
            <span className="reel-audio">
              <Music size={14} aria-hidden="true" />
              {reel.audioName || "Original audio"}
            </span>
            <span className="reel-views">
              <Eye size={14} aria-hidden="true" />
              {formatCount(reel.viewCount)} views
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
