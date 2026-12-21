import { Mic } from "lucide-react";
import {
  getImageSrcSet,
  getOptimizedImageUrl,
  getPlayableVideoUrl,
  getVideoPosterUrl,
} from "../../../api/mediaUrl.js";

export default function MessageMedia({ mediaUrl, mediaType, onOpenImage }) {
  if (!mediaUrl || !mediaType) return null;

  if (mediaType === "image") {
    return (
      <button
        type="button"
        className="discuss-media-image-btn"
        onClick={() => onOpenImage(mediaUrl)}
        aria-label="Open shared image"
      >
        <img
          className="discuss-media-image"
          src={getOptimizedImageUrl(mediaUrl, 800)}
          srcSet={getImageSrcSet(mediaUrl)}
          sizes="(max-width: 760px) 70vw, 360px"
          alt="Shared image"
          loading="lazy"
        />
      </button>
    );
  }

  if (mediaType === "video") {
    return (
      <video
        className="discuss-media-video"
        controls
        playsInline
        preload="metadata"
        poster={getVideoPosterUrl(mediaUrl, 640)}
        src={getPlayableVideoUrl(mediaUrl)}
      />
    );
  }

  if (mediaType === "audio") {
    return (
      <div className="discuss-media-audio-wrap">
        <Mic size={16} aria-hidden="true" />
        <audio
          className="discuss-media-audio"
          controls
          preload="metadata"
          src={mediaUrl}
        />
      </div>
    );
  }

  return null;
}
