import { useState } from "react";
import {
  getImageSrcSet,
  getOptimizedImageUrl,
} from "../api/mediaUrl.js";
import MediaLightbox from "./MediaLightbox.jsx";
import VideoPlayer from "./VideoPlayer.jsx";
import "./MediaGallery.css";

// Image aspect bounds (Facebook / X)
const MIN_IMAGE_RATIO = 0.8;
const MAX_IMAGE_RATIO = 1.91;
const DEFAULT_IMAGE_ASPECT = 4 / 3;

const GRID_LIMIT = 4;
const GRID_WIDTHS = [320, 640, 960, 1280];

// Module-level cache — survives unmounts so scroll-back never shifts
const ratioCache = new Map();

export default function MediaGallery({
  media,
  title,
  label = "Post media",
  variant = "feed",
  onMediaClick,
  priorityFirst = false,
}) {
  const items = (Array.isArray(media) ? media : []).filter((item) => item?.url);
  const [openIndex, setOpenIndex] = useState(null);
  const [ratios, setRatios] = useState(() => {
    const seed = {};
    items.forEach((item) => {
      if (item?.url && ratioCache.has(item.url)) {
        seed[item.url] = ratioCache.get(item.url);
      }
    });
    return seed;
  });

  if (items.length === 0) return null;

  const count = items.length;
  const galleryClass = `media-gallery media-gallery-${variant} ${
    variant === "feed" ? "post-media-gallery" : "post-cover-gallery"
  }`;
  const activeLightboxIndex =
    openIndex !== null && openIndex < count ? openIndex : null;

  const getRatio = (url) => ratios[url] ?? ratioCache.get(url);

  const handleImageLoad = (url) => (event) => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (!naturalWidth || !naturalHeight) return;
    const ratio = naturalWidth / naturalHeight;
    ratioCache.set(url, ratio);
    setRatios((prev) =>
      prev[url] === ratio ? prev : { ...prev, [url]: ratio }
    );
  };

  const openLightbox = (index) => {
    onMediaClick?.();
    setOpenIndex(index);
  };

  const lightbox = activeLightboxIndex !== null && (
    <MediaLightbox
      items={items}
      index={activeLightboxIndex}
      title={title}
      onClose={() => setOpenIndex(null)}
      onIndexChange={setOpenIndex}
    />
  );

  if (count === 1) {
    const item = items[0];
    const isVideo = item.type === "video";
    const ratio = getRatio(item.url);
    const slideAspect = ratio
      ? Math.max(MIN_IMAGE_RATIO, Math.min(MAX_IMAGE_RATIO, ratio))
      : DEFAULT_IMAGE_ASPECT;
    const useContain =
      !isVideo &&
      (!ratio || ratio < MIN_IMAGE_RATIO || ratio > MAX_IMAGE_RATIO);

    return (
      <div className={galleryClass} role="group" aria-label={`${label}, 1 item`}>
        <div
          className={`media-gallery-single ${
            isVideo ? "is-video" : "is-image"
          } ${useContain ? "is-contain" : "is-cover"}`}
          style={{ aspectRatio: isVideo ? "16 / 9" : String(slideAspect) }}
        >
          {useContain && (
            <div
              className="media-gallery-blur"
              style={{
                backgroundImage: `url(${getOptimizedImageUrl(item.url, 64)})`,
              }}
              aria-hidden="true"
            />
          )}

          {isVideo ? (
            <VideoPlayer url={item.url} title={title} variant="gallery" />
          ) : (
            <button
              type="button"
              className="media-gallery-tile"
              onClick={(event) => {
                event.stopPropagation();
                openLightbox(0);
              }}
              aria-label={`Open ${title || "post"} image 1`}
            >
              <img
                src={getOptimizedImageUrl(item.url, 1200)}
                srcSet={getImageSrcSet(item.url)}
                sizes="(max-width: 700px) 100vw, 680px"
                alt={item.altText || `${title || "Post"} image 1`}
                loading={priorityFirst ? "eager" : "lazy"}
                fetchPriority={priorityFirst ? "high" : "auto"}
                decoding="async"
                draggable={false}
                onLoad={handleImageLoad(item.url)}
              />
            </button>
          )}
        </div>
        {lightbox}
      </div>
    );
  }

  const tiles = items.slice(0, GRID_LIMIT);
  const hiddenCount = count - GRID_LIMIT;
  const layoutClass =
    count === 2 ? "is-two" : count === 3 ? "is-three" : "is-four";
  const tileSizes =
    count === 2
      ? "(max-width: 700px) 50vw, 340px"
      : "(max-width: 700px) 50vw, 220px";

  return (
    <div
      className={`${galleryClass} is-multi ${layoutClass}`}
      role="group"
      aria-label={`${label}, ${count} items`}
    >
      {tiles.map((item, index) => {
        if (item.type === "video") {
          return (
            <div
              key={item.id || item.url}
              className="media-gallery-tile is-video"
            >
              <VideoPlayer url={item.url} title={title} variant="gallery" />
            </div>
          );
        }

        const showMore = index === GRID_LIMIT - 1 && hiddenCount > 0;

        return (
          <button
            key={item.id || item.url}
            type="button"
            className="media-gallery-tile"
            onClick={(event) => {
              event.stopPropagation();
              openLightbox(index);
            }}
            aria-label={`Open ${title || "post"} image ${index + 1} of ${count}`}
          >
            <img
              src={getOptimizedImageUrl(item.url, 800)}
              srcSet={getImageSrcSet(item.url, GRID_WIDTHS)}
              sizes={tileSizes}
              alt={item.altText || `${title || "Post"} image ${index + 1}`}
              loading={priorityFirst && index === 0 ? "eager" : "lazy"}
              decoding="async"
              draggable={false}
              onLoad={handleImageLoad(item.url)}
            />
            {showMore && (
              <span className="media-gallery-more" aria-hidden="true">
                +{hiddenCount}
              </span>
            )}
          </button>
        );
      })}
      {lightbox}
    </div>
  );
}
