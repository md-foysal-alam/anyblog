import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Maximize2, Play } from "lucide-react";
import {
  getAdaptiveVideoUrl,
  getPlayableVideoUrl,
  getVideoPosterUrl,
} from "../api/mediaUrl.js";
import "./VideoPlayer.css";

export default function VideoPlayer({
  url,
  title,
  variant = "gallery",
  autoPlay = false,
  initialTime = 0,
  className = "",
  onExpand,
  onAspectRatio,
  onPlayback,
  previewOnly = false,
}) {
  const [started, setStarted] = useState(autoPlay && !previewOnly);
  const [buffering, setBuffering] = useState(autoPlay && !previewOnly);
  const [posterFailed, setPosterFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef(null);
  const wantsPlaybackRef = useRef(autoPlay && !previewOnly);
  const [saveData] = useState(() => Boolean(navigator.connection?.saveData));

  const label = title || "Post";
  const width = saveData ? 640 : variant === "lightbox" ? 1920 : 1280;
  const poster = getVideoPosterUrl(url, variant === "lightbox" ? 1280 : 800);
  const src = getPlayableVideoUrl(url, width);
  const streamUrl = getAdaptiveVideoUrl(
    url,
    saveData ? 360 : variant === "lightbox" ? 1080 : 720
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!started || failed || !video) return undefined;

    let active = true;
    let hls = null;
    let progressive = false;
    let resumeTime = initialTime;

    const requestPlayback = () => {
      if (!active || !wantsPlaybackRef.current || document.hidden) return;
      video.play().catch(() => {
        if (active) setBuffering(false);
      });
    };
    const playProgressive = () => {
      if (!active || progressive) return;
      progressive = true;
      resumeTime = video.currentTime || resumeTime;
      hls?.destroy();
      hls = null;
      video.src = src;
      video.load();
      requestPlayback();
    };
    const handleMetadata = () => {
      if (resumeTime > 0 && Number.isFinite(video.duration)) {
        video.currentTime = Math.min(resumeTime, video.duration);
        resumeTime = 0;
      }
    };
    const handleError = () => {
      if (!active) return;
      if (streamUrl && !progressive) {
        playProgressive();
      } else {
        setBuffering(false);
        setFailed(true);
      }
    };
    const handlePlay = () => {
      wantsPlaybackRef.current = true;
      hls?.startLoad();
    };
    const handlePause = () => {
      if (video.readyState > 0 && !video.error) {
        wantsPlaybackRef.current = false;
      }
      hls?.stopLoad();
    };
    const suspend = () => {
      wantsPlaybackRef.current = false;
      video.pause();
      hls?.stopLoad();
    };
    const onVisibilityChange = () => {
      if (document.hidden) suspend();
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) suspend();
    });

    video.addEventListener("loadedmetadata", handleMetadata);
    video.addEventListener("error", handleError);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    observer.observe(video);
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (!streamUrl) {
      playProgressive();
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = streamUrl;
      video.load();
      requestPlayback();
    } else {
      import("hls.js")
        .then(({ default: Hls }) => {
          if (!active) return;
          if (!Hls.isSupported()) {
            playProgressive();
            return;
          }

          hls = new Hls({
            capLevelToPlayerSize: true,
            startLevel: 0,
            maxBufferLength: 20,
            maxMaxBufferLength: 40,
            maxBufferSize: 30 * 1024 * 1024,
            backBufferLength: 15,
          });
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (!wantsPlaybackRef.current || document.hidden) hls?.stopLoad();
            requestPlayback();
          });
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal) playProgressive();
          });
          hls.loadSource(streamUrl);
          hls.attachMedia(video);
        })
        .catch(playProgressive);
    }

    return () => {
      active = false;
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      video.removeEventListener("loadedmetadata", handleMetadata);
      video.removeEventListener("error", handleError);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      hls?.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [started, failed, src, streamUrl, initialTime]);

  return (
    <div className={`video-player video-player-${variant} ${className}`}>
      {failed ? (
        <div className="video-player-error" role="alert">
          <span>This video could not be played. Check your connection.</span>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              wantsPlaybackRef.current = true;
              setBuffering(true);
              setFailed(false);
            }}
          >
            Try again
          </button>
        </div>
      ) : started ? (
        <>
          <video
            ref={videoRef}
            className="video-player-video"
            poster={poster && !posterFailed ? poster : undefined}
            controls
            playsInline
            preload="none"
            aria-label={`${label} video`}
            aria-busy={buffering}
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
            onPlaying={() => setBuffering(false)}
            onCanPlay={() => setBuffering(false)}
            onWaiting={() => setBuffering(true)}
            onSeeking={() => setBuffering(true)}
            onSeeked={() => setBuffering(false)}
            onPause={() => setBuffering(false)}
            onEnded={() => setBuffering(false)}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          />
          {buffering && (
            <div className="video-player-buffering" role="status">
              <LoaderCircle size={28} aria-hidden="true" />
              <span>Loading video…</span>
            </div>
          )}
        </>
      ) : (
        <button
          type="button"
          className="video-player-tile"
          disabled={previewOnly}
          onClick={(event) => {
            event.stopPropagation();
            wantsPlaybackRef.current = true;
            setBuffering(true);
            setStarted(true);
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
            onExpand(videoRef.current?.currentTime ?? 0);
          }}
          aria-label={`Open ${label} video in full viewer`}
        >
          <Maximize2 size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
