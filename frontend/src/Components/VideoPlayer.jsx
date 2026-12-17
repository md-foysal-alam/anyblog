import { useEffect, useRef, useState } from "react";
import { Maximize2, Play } from "lucide-react";
import { getPlayableVideoUrl, getVideoPosterUrl } from "../api/mediaUrl.js";
import "./VideoPlayer.css";

export default function VideoPlayer({
  url,
  title,
  variant = "gallery",
  autoPlay = false,
  className = "",
  onExpand,
  onAspectRatio,
  onPlayback,
  previewOnly = false
}) {
  const [playing, setPlaying] = useState(autoPlay);
  const [posterFailed, setPosterFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef(null);

  const label = title || "Post";
  const poster = getVideoPosterUrl(url, variant === "lightbox" ? 1280 : 800);
  const src = getPlayableVideoUrl(url);

  useEffect(() => {
    const video = videoRef.current;
    if (!playing || !video) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) video.pause();
    });
    const onVisibilityChange = () => {
      if (document.hidden) video.pause();
    };

    observer.observe(video);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      video.pause();
    };
  }, [playing, failed]);

  return (
    <div className={`video-player video-player-${variant} ${className}`}>
      {failed ? (
        <div className="video-player-error" role="alert">
          <span>This video could not be played.</span>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setFailed(false);
              setPlaying(false);
            }}
          >
            Try again
          </button>
        </div>
      ) : playing ? (
        <video
          ref={videoRef}
          className="video-player-video"
          src={src}
          poster={poster && !posterFailed ? poster : undefined}
          controls
          autoPlay
          playsInline
          preload="metadata"
          aria-label={`${label} video`}
          onLoadedMetadata={(event) => {
            const { videoWidth, videoHeight } = event.currentTarget;
            if (videoWidth && videoHeight) {
              onAspectRatio?.(videoWidth / videoHeight);
            }
          }}
          onPlay={(event) => {
            document.querySelectorAll("video").forEach((video) => {
              if (video !== event.currentTarget) video.pause();
            });
            onPlayback?.();
          }}
          onError={() => setFailed(true)}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        />
      ) : (
        <button
          type="button"
          className="video-player-tile"
          disabled={previewOnly}
          onClick={(event) => {
            event.stopPropagation();
            setPlaying(true);
          }}
          aria-label={`Play ${label} video`}
        >
          {poster && !posterFailed ? (
            <img
              src={poster}
              alt=""
              className="video-player-poster"
              loading="lazy"
              decoding="async"
              draggable={false}
              onLoad={(event) => {
                const { naturalWidth, naturalHeight } = event.currentTarget;
                if (naturalWidth && naturalHeight) {
                  onAspectRatio?.(naturalWidth / naturalHeight);
                }
              }}
              onError={() => setPosterFailed(true)}
            />
          ) : (
            <span className="video-player-fallback" aria-hidden="true" />
          )}
          <span className="video-player-play" aria-hidden="true">
            <Play size={24} fill="currentColor" />
          </span>
          <span className="video-player-label" aria-hidden="true">Video</span>
        </button>
      )}
      {onExpand && (
        <button
          type="button"
          className="video-player-expand"
          onClick={(event) => {
            event.stopPropagation();
            videoRef.current?.pause();
            onExpand();
          }}
          aria-label={`Open ${label} video in full viewer`}
        >
          <Maximize2 size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
