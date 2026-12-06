import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

import "./ImageCarousel.css";

export default function ImageCarousel({
  images,
  title,
  label = "Post media",
  variant = "feed",
  href,
  onImageClick,
  priorityFirst = false,
}) {
  const viewportRef = useRef(null);
  const [activePosition, setActivePosition] = useState({
    signature: "",
    index: 0,
  });
  const imageSignature = JSON.stringify(
    images.map((image) => [image.type, image.url])
  );
  const activeIndex =
    activePosition.signature === imageSignature ? activePosition.index : 0;

  useEffect(() => {
    viewportRef.current?.scrollTo({ left: 0 });
  }, [imageSignature]);

  const stopPropagation = (event) => {
    event.stopPropagation();
  };

  const scrollToIndex = (index) => {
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
  };

  const handleScroll = (event) => {
    const viewport = event.currentTarget;
    if (!viewport.clientWidth) return;

    const index = Math.round(viewport.scrollLeft / viewport.clientWidth);
    setActivePosition({
      signature: imageSignature,
      index: Math.max(0, Math.min(index, images.length - 1)),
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

  return (
    <div
      className={`image-carousel image-carousel-${variant} ${
        variant === "feed" ? "post-media-gallery" : "post-cover-gallery"
      }`}
      role="region"
      aria-label={`${label}, ${images.length} ${
        images.length === 1 ? "item" : "items"
      }`}
      aria-roledescription={images.length > 1 ? "carousel" : undefined}
    >
      <div
        ref={viewportRef}
        className="image-carousel-viewport"
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        tabIndex={images.length > 1 ? 0 : undefined}
      >
        <div className="image-carousel-track">
          {images.map((image, index) => {
            const isVideo = image.type === "video";
            const mediaElement = isVideo ? (
              <video
                src={image.url}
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
                fetchPriority={
                  priorityFirst && index === 0 ? "high" : "auto"
                }
                decoding="async"
              />
            );

            return (
              <div
                key={image.id || image.url}
                className="image-carousel-slide"
                role="group"
                aria-roledescription="slide"
                aria-label={`${isVideo ? "Video" : "Image"} ${
                  index + 1
                } of ${images.length}`}
              >
                {href && !isVideo ? (
                  <Link
                    to={href}
                    className="image-carousel-image-link"
                    onClick={onImageClick}
                    aria-label={`Open ${title || "post"}, ${
                      isVideo ? "video" : "image"
                    } ${
                      index + 1
                    }`}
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
        <div
          className="image-carousel-controls"
          onClick={stopPropagation}
          onKeyDown={stopPropagation}
        >
          <button
            type="button"
            className="image-carousel-button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Previous image"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="image-carousel-count" aria-live="polite">
            {activeIndex + 1} / {images.length}
          </span>
          <button
            type="button"
            className="image-carousel-button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex === images.length - 1}
            aria-label="Next image"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
