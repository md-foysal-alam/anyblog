import { useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import VideoPlayer from "./VideoPlayer.jsx";
import { getLightboxSrcSet, getOptimizedImageUrl } from "../api/mediaUrl.js";
import "./MediaLightbox.css";

const stop = (event) => event.stopPropagation();

export default function MediaLightbox({
  items,
  index,
  title,
  onClose,
  onIndexChange,
}) {
  const count = items.length;
  const item = items[index];
  const label = title || "Post";

  const goPrev = useCallback(() => {
    onIndexChange((index - 1 + count) % count);
  }, [count, index, onIndexChange]);

  const goNext = useCallback(() => {
    onIndexChange((index + 1) % count);
  }, [count, index, onIndexChange]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.target instanceof Element && event.target.closest("video")) {
        return;
      }
      if (event.key === "ArrowLeft") goPrev();
      if (event.key === "ArrowRight") goNext();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goPrev, goNext, onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  if (!item) return null;

  const isVideo = item.type === "video";
  const itemKey = item.id || item.url;

  return createPortal(
    <div
      className="media-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`${label} media viewer`}
      onClick={onClose}
    >
      <div className="media-lightbox-bar" onClick={stop}>
        <span className="media-lightbox-count" aria-live="polite">
          {index + 1} / {count}
        </span>
        <button
          type="button"
          className="media-lightbox-close"
          onClick={onClose}
          aria-label="Close viewer"
          autoFocus
        >
          <X size={22} />
        </button>
      </div>

      <div className="media-lightbox-media" onClick={stop}>
        {isVideo ? (
          <VideoPlayer
            key={itemKey}
            url={item.url}
            title={title}
            variant="lightbox"
            autoPlay
          />
        ) : (
          <img
            key={itemKey}
            className="media-lightbox-image"
            src={getOptimizedImageUrl(item.url, 1600)}
            srcSet={getLightboxSrcSet(item.url)}
            sizes="92vw"
            alt={item.altText || `${label} image ${index + 1}`}
            draggable={false}
          />
        )}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            className="media-lightbox-nav prev"
            onClick={(event) => {
              event.stopPropagation();
              goPrev();
            }}
            aria-label="Previous media"
          >
            <ChevronLeft size={26} />
          </button>
          <button
            type="button"
            className="media-lightbox-nav next"
            onClick={(event) => {
              event.stopPropagation();
              goNext();
            }}
            aria-label="Next media"
          >
            <ChevronRight size={26} />
          </button>
        </>
      )}
    </div>,
    document.body
  );
}
