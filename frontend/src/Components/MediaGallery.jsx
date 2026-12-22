import { lazy, Suspense, useState } from "react";
import {
  getImageSrcSet,
  getOptimizedImageUrl,
  getVideoPosterUrl
} from "../api/mediaUrl.js";
import "./MediaGallery.css";

// Video playback (hls.js) and the lightbox are heavy and only needed on
// interaction, so keep them out of the initial feed bundle.
const MediaLightbox = lazy(() => import("./MediaLightbox.jsx"));
const VideoPlayer = lazy(() => import("./VideoPlayer.jsx"));

const VideoFallback = () => (
  <div
    className="video-player media-gallery-tile media-gallery-video-fallback"
    aria-hidden="true"
  />
);

const MIN_IMAGE_RATIO = 0.8;
const MAX_IMAGE_RATIO = 1.91;
const DEFAULT_IMAGE_ASPECT = 4 / 3;
const GRID_LIMIT = 5;
const GRID_WIDTHS = [320, 640, 960, 1280];
const ratioCache = new Map();

export default function MediaGallery({
  media,
  title,
  label = "Post media",
  variant = "feed",
  onMediaClick,
  priorityFirst = false
}) {
  const items = (Array.isArray(media) ? media : []).filter((item) => item?.url);
  const itemsKey = items.map((item) => `${item.type}:${item.url}`).join("|");
  const [openState, setOpenState] = useState(null);
  const [videoStartTime, setVideoStartTime] = useState(0);
  const [ratios, setRatios] = useState({});

  if (items.length === 0) return null;

  const count = items.length;
  const openIndex =
    openState && openState.key === itemsKey ? openState.index : null;
  const galleryClass = `media-gallery media-gallery-${variant} ${
    variant === "feed" ? "post-media-gallery" : "post-cover-gallery"
  }`;
  const activeLightboxIndex =
    openIndex !== null && openIndex < count ? openIndex : null;
  const getRatio = (url) => ratios[url] ?? ratioCache.get(url);

  const saveRatio = (url, ratio) => {
    ratioCache.set(url, ratio);
    setRatios((current) =>
      current[url] === ratio ? current : { ...current, [url]: ratio }
    );
  };

  const handleImageLoad = (url) => (event) => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (naturalWidth && naturalHeight) {
      saveRatio(url, naturalWidth / naturalHeight);
    }
  };

  const openLightbox = (index, startTime = 0) => {
    document.querySelectorAll("video").forEach((video) => video.pause());
    onMediaClick?.();
    setVideoStartTime(startTime);
    setOpenState({ key: itemsKey, index });
  };

  const lightbox = activeLightboxIndex !== null && (
    <Suspense fallback={null}>
      <MediaLightbox
        items={items}
        index={activeLightboxIndex}
        title={title}
        startTime={videoStartTime}
        onClose={() => setOpenState(null)}
        onIndexChange={(index) => {
          setVideoStartTime(0);
          setOpenState({ key: itemsKey, index });
        }}
      />
    </Suspense>
  );

  if (count === 1) {
    const item = items[0];
    const isVideo = item.type === "video";
    const ratio = getRatio(item.url);
    const slideAspect = ratio
      ? Math.max(MIN_IMAGE_RATIO, Math.min(MAX_IMAGE_RATIO, ratio))
      : isVideo ? 16 / 9 : DEFAULT_IMAGE_ASPECT;
    const hasRatio = ratio !== undefined && ratio !== null;
    const isExtremeRatio = !hasRatio || ratio < MIN_IMAGE_RATIO || ratio > MAX_IMAGE_RATIO;
    const useContain = isVideo ? hasRatio && isExtremeRatio : isExtremeRatio;
    const blurUrl = useContain
      ? (isVideo
          ? getVideoPosterUrl(item.url, 64)
          : getOptimizedImageUrl(item.url, 64))
      : "";

    return (
      <div className={galleryClass} role="group" aria-label={`${label}, 1 item`}>
        <div
          className={`media-gallery-single ${
            isVideo ? "is-video" : "is-image"
          } ${useContain ? "is-contain" : "is-cover"}`}
          style={{ aspectRatio: String(slideAspect) }}
        >
          {blurUrl && (
            <div
              className="media-gallery-blur"
              style={{ backgroundImage: `url(${blurUrl})` }}
              aria-hidden="true"
            />
          )}
          {isVideo ? (
            <Suspense fallback={<VideoFallback />}>
              <VideoPlayer
                key={item.url}
                url={item.url}
                title={title}
                autoPlayInView
                onAspectRatio={(nextRatio) => saveRatio(item.url, nextRatio)}
                onExpand={(time) => openLightbox(0, time)}
                onPlayback={onMediaClick}
              />
            </Suspense>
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
  const hiddenCount = Math.max(0, count - GRID_LIMIT);
  const layoutClass =
    count === 2 ? "is-two" : count === 3 ? "is-three" : count === 4 ? "is-four" : "is-five";
  const landscapeLead = (getRatio(items[0].url) ?? DEFAULT_IMAGE_ASPECT) > 1;
  const orientationClass = landscapeLead ? "is-landscape-lead" : "is-portrait-lead";

  return (
    <div
      className={`${galleryClass} is-multi ${layoutClass} ${orientationClass}`}
      role="group"
      aria-label={`${label}, ${count} items`}
    >
      {tiles.map((item, index) => {
        const showMore = index === GRID_LIMIT - 1 && hiddenCount > 0;
        const itemLabel = `${title || "Post"} ${item.type === "video" ? "video" : "image"} ${index + 1} of ${count}`;
        const tileSizes = count >= 5 && index >= 2
          ? "(max-width: 700px) 33vw, 225px"
          : "(max-width: 700px) 50vw, 340px";

        if (item.type === "video") {
          return (
            <div key={`${index}-${item.url}`} className="media-gallery-tile is-video">
              <Suspense fallback={<VideoFallback />}>
                <VideoPlayer
                  url={item.url}
                  title={`${title || "Post"} attachment ${index + 1} of ${count}`}
                  onAspectRatio={(ratio) => saveRatio(item.url, ratio)}
                  onExpand={showMore ? undefined : (time) => openLightbox(index, time)}
                  onPlayback={onMediaClick}
                  previewOnly={showMore}
                />
              </Suspense>
              {showMore && (
                <button
                  type="button"
                  className="media-gallery-more is-interactive"
                  onClick={(event) => {
                    event.stopPropagation();
                    openLightbox(index);
                  }}
                  aria-label={`Open ${itemLabel} and ${hiddenCount} more attachments`}
                >
                  +{hiddenCount}
                </button>
              )}
            </div>
          );
        }

        return (
          <button
            key={`${index}-${item.url}`}
            type="button"
            className="media-gallery-tile"
            onClick={(event) => {
              event.stopPropagation();
              openLightbox(index);
            }}
            aria-label={`Open ${itemLabel}${showMore ? ` and ${hiddenCount} more attachments` : ""}`}
          >
            <img
              src={getOptimizedImageUrl(item.url, 800)}
              srcSet={getImageSrcSet(item.url, GRID_WIDTHS)}
              sizes={tileSizes}
              alt={item.altText || itemLabel}
              loading={priorityFirst && index === 0 ? "eager" : "lazy"}
              fetchPriority={priorityFirst && index === 0 ? "high" : "auto"}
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
