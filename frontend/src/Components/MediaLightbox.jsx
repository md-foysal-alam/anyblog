import { useCallback, useEffect, useRef, useState } from "react";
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
  startTime = 0,
  onClose,
  onIndexChange,
}) {
  const count = items.length;
  const item = items[index];
  const label = title || "Post";
  const dialogRef = useRef(null);
  const touchStartRef = useRef(null);
  const [returnFocus] = useState(() => document.activeElement);

  const goPrev = useCallback(() => {
    onIndexChange((index - 1 + count) % count);
  }, [count, index, onIndexChange]);

  const goNext = useCallback(() => {
    onIndexChange((index + 1) % count);
  }, [count, index, onIndexChange]);

  useEffect(() => {
    const onKey = (event) => {
      if (document.fullscreenElement) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key === "Tab") {
        const controls = Array.from(dialogRef.current?.querySelectorAll(
          "button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex='0']"
        ) ?? []).filter((control) => control.getClientRects().length);

        if (!controls?.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (!dialogRef.current.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
        return;
      }
      if (event.target instanceof Element && event.target.closest(".video-player, input, select")) {
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "ArrowLeft") goPrev();
        else goNext();
      }
    };

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [goPrev, goNext, onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      if (returnFocus instanceof HTMLElement && returnFocus.isConnected) {
        returnFocus.focus({ preventScroll: true });
      }
    };
  }, [returnFocus]);

  if (!item) return null;

  const isVideo = item.type === "video";
  const itemKey = `${index}-${item.url}`;

  return createPortal(
    <div
      ref={dialogRef}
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

      <div
        className="media-lightbox-media"
        onClick={stop}
        onTouchStart={(event) => {
          touchStartRef.current = !isVideo && event.touches.length === 1
            ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
            : null;
        }}
        onTouchEnd={(event) => {
          const start = touchStartRef.current;
          touchStartRef.current = null;
          if (!start || count < 2) return;
          const touch = event.changedTouches[0];
          const distanceX = touch.clientX - start.x;
          const distanceY = touch.clientY - start.y;
          if (Math.abs(distanceX) > 50 && Math.abs(distanceX) > Math.abs(distanceY)) {
            if (distanceX < 0) goNext();
            else goPrev();
          }
        }}
        onTouchCancel={() => { touchStartRef.current = null; }}
      >
        {isVideo ? (
          <VideoPlayer
            key={itemKey}
            url={item.url}
            title={title}
            variant="lightbox"
            initialTime={startTime}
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
