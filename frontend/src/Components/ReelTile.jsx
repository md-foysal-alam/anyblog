import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, Heart, MessageCircle, Pencil, Play, Trash2 } from "lucide-react";
import {
  formatCount,
  getReelVisibility,
} from "../pages/Reels/reelUtils.js";
import {
  getOptimizedImageUrl,
  getPlayableVideoUrl,
  getVideoPosterUrl,
} from "../api/mediaUrl.js";
import "./ReelTile.css";

/**
 * Shared reels thumbnail tile (used by the dashboard reels grid and reusable
 * anywhere reels are listed as a grid, e.g. profile / search results).
 */
export default function ReelTile({ reel, isOwner, onEdit, onDelete }) {
  const [imageFailed, setImageFailed] = useState(false);
  const poster = reel.thumbnailUrl
    ? getOptimizedImageUrl(reel.thumbnailUrl, 480)
    : getVideoPosterUrl(reel.videoUrl, 480);
  const visibility = getReelVisibility(reel.visibility);
  const VisibilityIcon = visibility.Icon;
  const caption = reel.caption?.trim();
  const reelPath = `/reels/${encodeURIComponent(reel.id)}`;

  return (
    <article className="reel-tile">
      <div className="reel-tile-thumb">
        <Link
          to={reelPath}
          className="reel-tile-thumb-link"
          aria-label={caption ? `Watch reel: ${caption}` : "Watch this reel"}
        >
          {poster && !imageFailed ? (
            <img
              src={poster}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <video
              src={getPlayableVideoUrl(reel.videoUrl, 480)}
              muted
              playsInline
              preload="metadata"
            />
          )}
          <span className="reel-tile-shade" aria-hidden="true" />
          <span className="reel-tile-play" aria-hidden="true">
            <Play size={18} fill="currentColor" />
          </span>
          {isOwner && (
            <span className="reel-tile-visibility">
              <VisibilityIcon size={12} aria-hidden="true" />
              {visibility.label}
            </span>
          )}
          <span className="reel-tile-views">
            <Eye size={13} aria-hidden="true" />
            {formatCount(reel.viewCount)}
          </span>
        </Link>

        {isOwner && (
          <div className="reel-tile-tools">
            <button
              type="button"
              className="reel-tile-tool"
              onClick={() => onEdit?.(reel)}
              aria-label="Edit reel"
              title="Edit reel"
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              className="reel-tile-tool danger"
              onClick={() => onDelete?.(reel)}
              aria-label="Delete reel"
              title="Delete reel"
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="reel-tile-body">
        <Link
          to={reelPath}
          className="reel-tile-caption"
          title={caption || "Watch reel"}
        >
          {caption || "Watch reel"}
        </Link>
        <div className="reel-tile-meta">
          <span title={`${reel.reactionCount ?? 0} likes`}>
            <Heart size={13} aria-hidden="true" />
            {formatCount(reel.reactionCount)}
          </span>
          <span title={`${reel.commentCount ?? 0} comments`}>
            <MessageCircle size={13} aria-hidden="true" />
            {formatCount(reel.commentCount)}
          </span>
        </div>
      </div>
    </article>
  );
}
