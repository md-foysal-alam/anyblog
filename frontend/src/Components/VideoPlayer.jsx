import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { getPlayableVideoUrl, getVideoPosterUrl } from "../api/mediaUrl.js";
import "./VideoPlayer.css";

export default function VideoPlayer({
  url,
  title,
  variant = "gallery",
  autoPlay = false,
  className = "",
}) {
  const [playing, setPlaying] = useState(autoPlay);
  const [posterFailed, setPosterFailed] = useState(false);
  const videoRef = useRef(null);

  const label = title || "Post";
  const poster = getVideoPosterUrl(url, variant === "lightbox" ? 1280 : 800);
  const src = getPlayableVideoUrl(url);

  useEffect(() => {
    if (!playing || !autoPlay) return;
    videoRef.current?.play?.().catch(() => {});
  }, [playing, autoPlay]);

  if (playing) {
    return (
      <video
        ref={videoRef}
        className={`video-player-video ${className}`}
        src={src}
        poster={poster && !posterFailed ? poster : undefined}
        controls
        autoPlay
        playsInline
        preload="metadata"
        aria-label={`${label} video`}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      />
    );
  }

  return (
    <button
      type="button"
      className={`video-player-tile ${className}`}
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
          onError={() => setPosterFailed(true)}
        />
      ) : (
        <span className="video-player-fallback" aria-hidden="true" />
      )}
      <span className="video-player-play" aria-hidden="true">
        <Play size={24} fill="currentColor" />
      </span>
    </button>
  );
}
