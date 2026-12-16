import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { getCropTransformStyle } from "../api/media.js";
import "./ImageCarousel.css";

// Image aspect bounds (Facebook / X)
const MIN_IMAGE_RATIO = 0.8;
const MAX_IMAGE_RATIO = 1.91;

const DEFAULT_IMAGE_ASPECT = 4 / 5;

// Module-level cache — survives unmounts so scroll-back never shifts
const ratioCache = new Map();

export default function ImageCarousel({
  images,
  title,
  label = "Post media",
  variant = "feed",
  href,
  linkState,
  onImageClick,
  priorityFirst = false,
}) {
  const viewportRef = useRef(null);
  const [viewportHeight, setViewportHeight] = useState(null);
  const [activePosition, setActivePosition] = useState({
    signature: "",
    index: 0,
  });

  const [ratios, setRatios] = useState(() => {
    const seed = {};
    images.forEach((img) => {
      if (!img?.url) return;
      const cached = ratioCache.get(img.url);
      if (cached !== undefined) seed[img.url] = cached;
    });
    return seed;
  });

  const imageSignature = JSON.stringify(
    images.map((image) => [image.type, image.url])
  );
  const activeIndex =
    activePosition.signature === imageSignature ? activePosition.index : 0;
  const isSingle = images.length === 1;

  useEffect(() => {
    viewportRef.current?.scrollTo({ left: 0 });
  }, [imageSignature]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const slide = viewport?.querySelectorAll(".image-carousel-slide")[
      activeIndex
    ];
    if (!slide) return undefined;

    const updateHeight = () => {
      const nextHeight = Math.ceil(slide.getBoundingClientRect().height);
      setViewportHeight((current) =>
        current === nextHeight ? current : nextHeight
      );
    };

    updateHeight();
    window.addEventListener("resize", updateHeight);
    if (typeof ResizeObserver === "undefined") {
      return () => window.removeEventListener("resize", updateHeight);
    }

    const observer = new ResizeObserver(updateHeight);
    observer.observe(slide);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateHeight);
    };
  }, [activeIndex, imageSignature]);

  const stopPropagation = (event) => event.stopPropagation();

  const scrollToIndex = useCallback(
    (index) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const nextIndex = Math.max(0, Math.min(index, images.length - 1));
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      setActivePosition({ signature: imageSignature, index: nextIndex });
      viewport.scrollTo({
        left: nextIndex * viewport.clientWidth,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    },
    [imageSignature, images.length]
  );

  const handleScroll = (event) => {
    const viewport = event.currentTarget;
    if (!viewport.clientWidth) return;
    const idx = Math.round(viewport.scrollLeft / viewport.clientWidth);
    setActivePosition({
      signature: imageSignature,
      index: Math.max(0, Math.min(idx, images.length - 1)),
    });
  };

  const handleKeyDown = (event) => {
    if (event.key === "ArrowLeft" && activeIndex > 0) {
      event.preventDefault();
      scrollToIndex(activeIndex - 1);
    } else if (
      event.key === "ArrowRight" &&
      activeIndex < images.length - 1
    ) {
      event.preventDefault();
      scrollToIndex(activeIndex + 1);
    }
  };

  const handleImageLoad = (url) => (event) => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (!naturalWidth || !naturalHeight) return;
    const ratio = naturalWidth / naturalHeight;
    ratioCache.set(url, ratio);
    setRatios((prev) =>
      prev[url] === ratio ? prev : { ...prev, [url]: ratio }
    );
  };

  const getSlideAspect = (image) => {
    const ratio = ratios[image.url];

    if (!ratio) return DEFAULT_IMAGE_ASPECT;
    return Math.max(MIN_IMAGE_RATIO, Math.min(MAX_IMAGE_RATIO, ratio));
  };

  // Still respects server-side crop data (hasCrop/objectPosition/zoom/rotation)
  const buildCoverStyle = (image, aspectRatio) => {
    const pos = image.objectPosition || "center";
    const zoom = Number(image.cropZoom) || 1;
    const rot = Number(image.cropRotation) || 0;

    if (pos === "center" && zoom === 1 && rot === 0) {
      return { objectPosition: pos };
    }

    return {
      objectPosition: pos,
      ...getCropTransformStyle({
        zoom,
        rotation: rot,
        aspectRatio,
        origin: pos,
      }),
    };
  };

  if (!images.length) return null;

  return (
    <div
      className={`image-carousel image-carousel-${variant} ${
        isSingle ? "is-single" : "is-multi"
      } ${variant === "feed" ? "post-media-gallery" : "post-cover-gallery"}`}
      role={images.length > 1 ? "region" : undefined}
      aria-label={`${label}, ${images.length} ${
        images.length === 1 ? "item" : "items"
      }`}
      aria-roledescription={images.length > 1 ? "carousel" : undefined}
    >
      <div
        ref={viewportRef}
        className="image-carousel-viewport"
        style={viewportHeight ? { height: viewportHeight } : undefined}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        tabIndex={images.length > 1 ? 0 : undefined}
      >
        <div className="image-carousel-track">
          {images.map((image, index) => {
            const isVideo = image.type === "video";
            const ratio = ratios[image.url];
            const slideAspect = getSlideAspect(image);

            const useContain =
              isVideo ||
              !ratio ||
              ratio < MIN_IMAGE_RATIO ||
              ratio > MAX_IMAGE_RATIO;

            const coverStyle =
              !isVideo && !useContain
                ? buildCoverStyle(image, slideAspect)
                : undefined;

            const blurUrl = isVideo ? image.poster : image.url;
            const showBlur = useContain && !!blurUrl;

            const mediaElement = isVideo ? (
              <video
                src={image.url}
                poster={image.poster}
                className="image-carousel-image"
                controls
                playsInline
                preload="metadata"
                aria-label={`${title || "Post"} video ${index + 1}`}
                onClick={stopPropagation}
                onKeyDown={stopPropagation}
              />
            ) : (
              <img
                src={image.url}
                alt={`${title || "Post"} image ${index + 1}`}
                className="image-carousel-image"
                loading={priorityFirst && index === 0 ? "eager" : "lazy"}
                fetchPriority={priorityFirst && index === 0 ? "high" : "auto"}
                decoding="async"
                draggable={false}
                onLoad={handleImageLoad(image.url)}
                style={coverStyle}
              />
            );

            return (
              <div
                key={image.id || image.url}
                className={`image-carousel-slide ${
                  useContain ? "is-contain" : "is-cover"
                } ${isVideo ? "is-video" : ""}`}
                style={{ aspectRatio: isVideo ? "auto" : slideAspect }}
                role="group"
                aria-roledescription="slide"
                aria-label={`${isVideo ? "Video" : "Image"} ${
                  index + 1
                } of ${images.length}`}
              >
                {showBlur && (
                  <div
                    className="image-carousel-blur"
                    style={{ backgroundImage: `url(${blurUrl})` }}
                    aria-hidden="true"
                  />
                )}

                {href && !isVideo ? (
                  <Link
                    to={href}
                    state={linkState}
                    className="image-carousel-image-link"
                    onClick={onImageClick}
                    aria-label={`Open ${title || "post"}, ${
                      isVideo ? "video" : "image"
                    } ${index + 1}`}
                  >
                    {mediaElement}
                  </Link>
                ) : (
                  mediaElement
                )}
              </div>
            );
          })}
        </div>
      </div>

      {images.length > 1 && (
        <>
          <button
            type="button"
            className="image-carousel-nav image-carousel-nav-prev"
            onClick={(event) => {
              event.stopPropagation();
              scrollToIndex(activeIndex - 1);
            }}
            disabled={activeIndex === 0}
            aria-label="Previous image"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            className="image-carousel-nav image-carousel-nav-next"
            onClick={(event) => {
              event.stopPropagation();
              scrollToIndex(activeIndex + 1);
            }}
            disabled={activeIndex === images.length - 1}
            aria-label="Next image"
          >
            <ChevronRight size={20} />
          </button>

          <span className="image-carousel-counter" aria-live="polite">
            {activeIndex + 1} / {images.length}
          </span>

          <div
            className="image-carousel-dots"
            role="tablist"
            aria-label="Image navigation"
          >
            {images.map((_, index) => (
              <button
                key={index}
                type="button"
                role="tab"
                aria-selected={index === activeIndex}
                className={`image-carousel-dot ${
                  index === activeIndex ? "is-active" : ""
                }`}
                onClick={(event) => {
                  event.stopPropagation();
                  scrollToIndex(index);
                }}
                aria-label={`Go to image ${index + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}