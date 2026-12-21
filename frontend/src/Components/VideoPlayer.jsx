import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Check,
  LoaderCircle,
  Maximize,
  Maximize2,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Settings2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  getAdaptiveVideoUrl,
  getPlayableVideoUrl,
  getVideoPosterUrl,
} from "../api/mediaUrl.js";
import "./VideoPlayer.css";

const formatTime = (value) => {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours ? `${hours}:` : ""}${hours ? String(minutes).padStart(2, "0") : minutes}:${String(seconds % 60).padStart(2, "0")}`;
};

const warmStreaming = () => import("hls.js").catch(() => {});

// One sound preference shared by every player so muting/unmuting one video
// applies to all videos in the feed and viewer.
let globalMuted = false;
const muteSubscribers = new Set();
const subscribeMuted = (listener) => {
  muteSubscribers.add(listener);
  return () => muteSubscribers.delete(listener);
};
const getMutedSnapshot = () => globalMuted;
const setGlobalMuted = (next) => {
  const value = Boolean(next);
  if (value === globalMuted) return;
  globalMuted = value;
  muteSubscribers.forEach((listener) => listener());
};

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
  autoPlayInView = false,
}) {
  const [started, setStarted] = useState(autoPlay && !previewOnly);
  const [buffering, setBuffering] = useState(autoPlay && !previewOnly);
  const [posterFailed, setPosterFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [time, setTime] = useState(initialTime);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const muted = useSyncExternalStore(subscribeMuted, getMutedSnapshot, getMutedSnapshot);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [quality, setQuality] = useState("auto");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [controlError, setControlError] = useState("");
  const [scrubbing, setScrubbing] = useState(false);
  const [hoverRatio, setHoverRatio] = useState(null);
  const [saveData] = useState(() => Boolean(navigator.connection?.saveData));
  const rootRef = useRef(null);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const resumeFileRef = useRef(null);
  const settingsButtonRef = useRef(null);
  const positionRef = useRef(initialTime);
  const wantsPlaybackRef = useRef(autoPlay && !previewOnly);
  const userPausedRef = useRef(false);
  const hideTimerRef = useRef(null);

  const updateMuted = (value) => {
    setGlobalMuted(typeof value === "function" ? value(getMutedSnapshot()) : value);
  };

  const label = title || "Post";
  const width = quality === "360" ? 640 : quality === "720" ? 1280
    : quality === "1080" ? 1920 : saveData ? 640 : 1280;
  const poster = getVideoPosterUrl(url, variant === "lightbox" ? 1280 : 800);
  const src = getPlayableVideoUrl(url, width);
  const streamUrl = quality === "auto"
    ? getAdaptiveVideoUrl(url, saveData ? 360 : variant === "lightbox" ? 1080 : 720)
    : "";
  const progress = duration ? Math.min(100, (time / duration) * 100) : 0;
  const bufferedProgress = duration ? Math.min(100, (buffered / duration) * 100) : 0;
  const hoverPercent = hoverRatio !== null ? hoverRatio * 100 : 0;
  const hoverTime = hoverRatio !== null && duration > 0 ? hoverRatio * duration : null;
  const showControls = controlsVisible || !playing || buffering || settingsOpen;

  useEffect(() => {
    const video = videoRef.current;
    if (!started || failed || !video) return undefined;

    let active = true;
    let hls = null;
    let startupTimer;
    let manifestReady = false;
    let sourceMode = "hls";
    let triedOriginal = false;
    let triedOptimized = false;
    let fileSuspended = false;
    let resumeTime = positionRef.current;

    video.muted = getMutedSnapshot();

    const requestPlayback = () => {
      if (!active || !wantsPlaybackRef.current || document.hidden) return;
      video.play().catch((error) => {
        if (!active || error.name !== "NotAllowedError") return;
        if (autoPlayInView && !video.muted) {
          video.muted = true;
          setGlobalMuted(true);
          video.play().catch(() => {
            if (!active) return;
            wantsPlaybackRef.current = false;
            setBuffering(false);
            setPlaying(false);
          });
          return;
        }
        wantsPlaybackRef.current = false;
        setBuffering(false);
        setPlaying(false);
      });
    };
    const playFile = (optimized = false) => {
      if (!active) return;
      window.clearTimeout(startupTimer);
      resumeTime = video.currentTime || resumeTime;
      sourceMode = optimized ? "optimized" : "original";
      if (optimized) triedOptimized = true;
      else triedOriginal = true;
      hls?.destroy();
      hls = null;
      hlsRef.current = null;
      video.src = optimized ? src : url;
      video.load();
      requestPlayback();
    };
    const handleError = () => {
      if (!active || fileSuspended) return;
      const failPlayback = () => {
        window.clearTimeout(startupTimer);
        hls?.destroy();
        hls = null;
        hlsRef.current = null;
        setBuffering(false);
        setFailed(true);
      };

      // Streaming failed: try the smaller H.264 MP4 before the original upload.
      if (sourceMode === "hls") {
        if (src !== url) playFile(true);
        else playFile();
        return;
      }

      if (sourceMode === "optimized") {
        if (!triedOriginal) playFile();
        else failPlayback();
        return;
      }

      if (!triedOptimized && src !== url) playFile(true);
      else failPlayback();
    };
    const armStartupTimer = () => {
      window.clearTimeout(startupTimer);
      if (sourceMode !== "hls") return;
      startupTimer = window.setTimeout(() => {
        if (active && wantsPlaybackRef.current && !document.hidden) playFile();
      }, 4500);
    };
    const handleMetadata = () => {
      if (resumeTime > 0 && Number.isFinite(video.duration)) {
        video.currentTime = Math.min(resumeTime, video.duration);
        resumeTime = 0;
      }
    };
    const handlePlay = () => {
      wantsPlaybackRef.current = true;
      hls?.startLoad();
      armStartupTimer();
    };
    const handlePause = () => {
      if (!video.paused) return;
      window.clearTimeout(startupTimer);
      if (video.readyState > 0 && !video.error) wantsPlaybackRef.current = false;
      hls?.stopLoad();
    };
    const handlePlaying = () => window.clearTimeout(startupTimer);
    const suspend = () => {
      wantsPlaybackRef.current = false;
      video.pause();
      hls?.stopLoad();
      window.clearTimeout(startupTimer);
      if (sourceMode !== "hls" && !fileSuspended) {
        resumeTime = video.currentTime || resumeTime;
        positionRef.current = resumeTime;
        fileSuspended = true;
        video.removeAttribute("src");
        video.load();
      }
    };
    resumeFileRef.current = () => {
      if (!active || !fileSuspended) return;
      fileSuspended = false;
      resumeTime = positionRef.current;
      video.src = sourceMode === "optimized" ? src : url;
      video.load();
    };
    const resumeFromView = () => {
      if (!active || document.hidden || video.ended) return;
      if (sourceMode === "hls" && !manifestReady) return;
      wantsPlaybackRef.current = true;
      if (sourceMode === "hls") {
        hlsRef.current?.startLoad(video.currentTime || resumeTime || 0);
      } else {
        resumeFileRef.current?.();
      }
      requestPlayback();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (document.pictureInPictureElement !== video) suspend();
        return;
      }
      if (!active || fileSuspended || !wantsPlaybackRef.current) return;
      if (sourceMode === "hls") {
        if (manifestReady) hlsRef.current?.startLoad(resumeTime || video.currentTime || 0);
      } else {
        resumeFileRef.current?.();
      }
      requestPlayback();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (document.pictureInPictureElement === video) return;
        if (entry.intersectionRatio >= 0.6) {
          if (!autoPlayInView) return;
          if (userPausedRef.current) resumeFileRef.current?.();
          else resumeFromView();
        } else if (!entry.isIntersecting || entry.intersectionRatio < 0.25) {
          if (!video.paused) suspend();
        }
      },
      { threshold: [0, 0.25, 0.6] }
    );

    video.addEventListener("loadedmetadata", handleMetadata);
    video.addEventListener("error", handleError);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("playing", handlePlaying);
    video.addEventListener("waiting", armStartupTimer);
    observer.observe(video);
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (!streamUrl) {
      playFile(quality !== "original" && src !== url);
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = streamUrl;
      video.load();
      requestPlayback();
      armStartupTimer();
    } else {
      armStartupTimer();
      import("hls.js")
        .then(({ default: Hls }) => {
          if (!active || sourceMode !== "hls") return;
          if (!Hls.isSupported()) {
            playFile();
            return;
          }
          hls = new Hls({
            autoStartLoad: false,
            capLevelToPlayerSize: true,
            startLevel: 0,
            maxBufferLength: 15,
            maxMaxBufferLength: 30,
            maxBufferSize: 30 * 1024 * 1024,
            backBufferLength: 10,
          });
          hlsRef.current = hls;
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            manifestReady = true;
            if (!active || !wantsPlaybackRef.current || document.hidden) return;
            hls?.startLoad(resumeTime);
            if (resumeTime > 0) video.currentTime = resumeTime;
            requestPlayback();
          });
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal) handleError();
          });
          hls.loadSource(streamUrl);
          hls.attachMedia(video);
        })
        .catch(() => {
          if (active && sourceMode === "hls") playFile();
        });
    }

    return () => {
      active = false;
      window.clearTimeout(startupTimer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      video.removeEventListener("loadedmetadata", handleMetadata);
      video.removeEventListener("error", handleError);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("playing", handlePlaying);
      video.removeEventListener("waiting", armStartupTimer);
      hls?.destroy();
      hlsRef.current = null;
      resumeFileRef.current = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [started, failed, src, streamUrl, url, quality, autoPlayInView]);

  useEffect(() => {
    if (!autoPlayInView || previewOnly || started || failed) return undefined;
    const node = rootRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.6) return;
        if (userPausedRef.current) return;
        observer.disconnect();
        const activation = navigator.userActivation;
        if (!getMutedSnapshot() && activation && !activation.hasBeenActive) {
          setGlobalMuted(true);
        }
        wantsPlaybackRef.current = true;
        setBuffering(true);
        setStarted(true);
      },
      { threshold: 0.6 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [autoPlayInView, previewOnly, started, failed]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
    video.playbackRate = speed;
  }, [volume, muted, speed, started, failed]);

  useEffect(() => {
    const handleChange = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", handleChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleChange);
      window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const revealControls = () => {
    setControlsVisible(true);
    window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 2500);
  };
  const handleTogglePlay = (event) => {
    revealControls();
    setControlError("");
    if (!started || failed) {
      rootRef.current?.focus({ preventScroll: true });
      userPausedRef.current = false;
      wantsPlaybackRef.current = true;
      setFailed(false);
      setBuffering(true);
      setStarted(true);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (event?.currentTarget?.classList.contains("video-player-center")) {
      rootRef.current?.focus({ preventScroll: true });
    }
    if (video.paused || video.ended || ended) {
      if (video.ended || ended) {
        video.currentTime = 0;
        positionRef.current = 0;
      }
      userPausedRef.current = false;
      resumeFileRef.current?.();
      wantsPlaybackRef.current = true;
      hlsRef.current?.startLoad();
      video.play().catch(() => setBuffering(false));
    } else {
      userPausedRef.current = true;
      wantsPlaybackRef.current = false;
      video.pause();
    }
  };
  const handleSeek = (value) => {
    const video = videoRef.current;
    if (!video || !duration) return;
    const next = Math.min(duration, Math.max(0, Number(value)));
    video.currentTime = next;
    positionRef.current = next;
    setTime(next);
    if (wantsPlaybackRef.current && !scrubbing) hlsRef.current?.startLoad(next);
    revealControls();
  };
  const finishScrub = () => {
    setScrubbing(false);
    const video = videoRef.current;
    if (video && wantsPlaybackRef.current) {
      hlsRef.current?.startLoad(video.currentTime || 0);
    }
  };
  const handleTimelineHover = (event) => {
    if (!duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    setHoverRatio(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)));
  };
  const handleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (rootRef.current?.requestFullscreen) await rootRef.current.requestFullscreen();
      else if (videoRef.current?.webkitEnterFullscreen) videoRef.current.webkitEnterFullscreen();
      else setControlError("Fullscreen isn't available in this browser.");
    } catch {
      setControlError("Couldn't open fullscreen. Try again.");
    }
  };
  const handlePictureInPicture = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await videoRef.current.requestPictureInPicture();
    } catch {
      setControlError("Picture-in-picture isn't available for this video yet.");
    }
  };
  const handleKeyDown = (event) => {
    event.stopPropagation();
    if (previewOnly || event.target.closest("button, input, select")) return;
    const key = event.key.toLowerCase();
    if (![" ", "k", "m", "f", "arrowleft", "arrowright"].includes(key)) return;
    event.preventDefault();
    revealControls();
    if (key === " " || key === "k") handleTogglePlay();
    if (key === "m") updateMuted((current) => !current);
    if (key === "f") handleFullscreen();
    if (key === "arrowleft") handleSeek(time - 5);
    if (key === "arrowright") handleSeek(time + 5);
  };

  return (
    <div
      ref={rootRef}
      className={`video-player video-player-${variant} ${started ? "is-started" : ""} ${playing ? "is-playing" : "is-paused"} ${showControls ? "has-controls" : ""} ${className}`}
      tabIndex={previewOnly ? undefined : 0}
      role="group"
      aria-label={`${label} video player`}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={handleKeyDown}
      onPointerMove={revealControls}
      onPointerLeave={() => setControlsVisible(false)}
      onFocus={revealControls}
    >
      {failed ? (
        <div className="video-player-error" role="alert">
          <span>This video could not be played. Check your connection.</span>
          <button type="button" onClick={handleTogglePlay}>Try again</button>
        </div>
      ) : started ? (
        <>
          <video
            ref={videoRef}
            className="video-player-video"
            poster={poster && !posterFailed ? poster : undefined}
            playsInline
            preload="auto"
            aria-label={`${label} video`}
            aria-busy={buffering}
            onLoadedMetadata={(event) => {
              const video = event.currentTarget;
              video.volume = volume;
              video.muted = getMutedSnapshot();
              video.playbackRate = speed;
              setDuration(Number.isFinite(video.duration) ? video.duration : 0);
              if (video.videoWidth && video.videoHeight) onAspectRatio?.(video.videoWidth / video.videoHeight);
            }}
            onDurationChange={(event) => {
              const value = event.currentTarget.duration;
              setDuration(Number.isFinite(value) ? value : 0);
            }}
            onEmptied={() => setBuffered(0)}
            onTimeUpdate={(event) => {
              if (!event.currentTarget.readyState) return;
              positionRef.current = event.currentTarget.currentTime;
              setTime(event.currentTarget.currentTime);
            }}
            onProgress={(event) => {
              const ranges = event.currentTarget.buffered;
              setBuffered(ranges.length ? ranges.end(ranges.length - 1) : 0);
            }}
            onPlay={(event) => {
              document.querySelectorAll("video").forEach((video) => {
                if (video !== event.currentTarget) video.pause();
              });
              setPlaying(true);
              setEnded(false);
              revealControls();
              onPlayback?.();
            }}
            onPlaying={() => { setPlaying(true); setBuffering(false); }}
            onCanPlay={() => setBuffering(false)}
            onWaiting={() => setBuffering(true)}
            onSeeking={() => setBuffering(true)}
            onSeeked={() => setBuffering(false)}
            onPause={(event) => {
              if (event.currentTarget.paused) { setPlaying(false); setBuffering(false); }
            }}
            onEnded={() => { setPlaying(false); setBuffering(false); setEnded(true); }}
            onVolumeChange={(event) => {
              const nextMuted = event.currentTarget.muted;
              if (getMutedSnapshot() !== nextMuted) setGlobalMuted(nextMuted);
              setVolume(event.currentTarget.volume);
            }}
            onClick={(event) => {
              rootRef.current?.focus({ preventScroll: true });
              handleTogglePlay(event);
            }}
          />
          <button
            className={`video-player-center${!playing && !buffering ? " is-visible" : ""}${ended ? " is-replay" : ""}`}
            type="button"
            onClick={handleTogglePlay}
            aria-label={ended ? "Replay video" : "Play video"}
            aria-hidden={playing || buffering}
            tabIndex={!playing && !buffering ? 0 : -1}
          >
            <span className="video-player-toggle-icon" key={ended ? "replay" : "play"}>
              {ended ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" fill="currentColor" />}
            </span>
          </button>
          {buffering && (
            <div className="video-player-buffering" role="status" aria-label="Buffering video">
              <LoaderCircle size={32} aria-hidden="true" />
            </div>
          )}
          <div className="video-player-controls" aria-label="Playback controls">
            <div
              className={`video-player-timeline${scrubbing ? " is-scrubbing" : ""}`}
              style={{
                "--video-progress": `${progress}%`,
                "--video-buffered": `${bufferedProgress}%`,
                "--video-hover": `${hoverPercent}%`,
              }}
              onPointerMove={handleTimelineHover}
              onPointerLeave={() => setHoverRatio(null)}
            >
              <div className="video-player-timeline-track" aria-hidden="true">
                <span className="video-player-timeline-hover" />
                <span className="video-player-timeline-buffered" />
                <span className="video-player-timeline-progress" />
                <span className="video-player-timeline-knob" />
              </div>
              {hoverTime !== null && (
                <span
                  className="video-player-timeline-tip"
                  style={{ left: `clamp(22px, ${hoverPercent}%, calc(100% - 22px))` }}
                  aria-hidden="true"
                >
                  {formatTime(hoverTime)}
                </span>
              )}
              <input
                type="range"
                className="video-player-timeline-input"
                min="0"
                max={duration || 1}
                step="0.1"
                value={Math.min(time, duration || 1)}
                disabled={!duration}
                onChange={(event) => handleSeek(event.target.value)}
                onPointerDown={(event) => {
                  setScrubbing(true);
                  revealControls();
                  try {
                    event.currentTarget.setPointerCapture(event.pointerId);
                  } catch {
                    // Pointer capture is best-effort; native range dragging still works.
                  }
                }}
                onPointerUp={finishScrub}
                onPointerCancel={() => setScrubbing(false)}
                onLostPointerCapture={() => setScrubbing(false)}
                aria-label="Seek video"
                aria-valuetext={`${formatTime(time)} of ${formatTime(duration)}`}
              />
            </div>
            <div className="video-player-control-row">
              <button
                type="button"
                className="video-player-toggle"
                onClick={handleTogglePlay}
                aria-label={playing ? "Pause video" : ended ? "Replay video" : "Play video"}
                title={playing ? "Pause (K)" : "Play (K)"}
              >
                <span
                  className="video-player-toggle-icon"
                  key={playing ? "pause" : ended ? "replay" : "play"}
                >
                  {playing ? (
                    <Pause aria-hidden="true" fill="currentColor" />
                  ) : ended ? (
                    <RotateCcw aria-hidden="true" />
                  ) : (
                    <Play aria-hidden="true" fill="currentColor" />
                  )}
                </span>
              </button>
              <div className="video-player-volume">
                <button type="button" onClick={() => updateMuted((current) => !current)} aria-label={muted || volume === 0 ? "Unmute video" : "Mute video"} title="Sound (M)">
                  {muted || volume === 0 ? <VolumeX /> : <Volume2 />}
                </button>
                <input
                  type="range"
                  className="video-player-volume-input"
                  min="0"
                  max="1"
                  step="0.05"
                  value={muted ? 0 : volume}
                  style={{ "--video-volume": `${(muted ? 0 : volume) * 100}%` }}
                  onChange={(event) => { setVolume(Number(event.target.value)); updateMuted(false); }}
                  aria-label="Volume"
                />
              </div>
              <span className="video-player-time">{formatTime(time)} / {formatTime(duration)}</span>
              <div className="video-player-control-spacer" />
              <button ref={settingsButtonRef} type="button" onClick={() => setSettingsOpen((current) => !current)} aria-label="Video settings" aria-expanded={settingsOpen} title="Settings">
                <Settings2 />
              </button>
              {document.pictureInPictureEnabled && (
                <button className="video-player-pip" type="button" onClick={handlePictureInPicture} aria-label="Picture-in-picture" disabled={!duration} title="Picture-in-picture">
                  <PictureInPicture2 />
                </button>
              )}
              <button type="button" onClick={handleFullscreen} aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"} title="Fullscreen (F)">
                {fullscreen ? <Minimize /> : <Maximize />}
              </button>
            </div>
          </div>
          {settingsOpen && (
            <div className="video-player-settings" role="group" aria-label="Video settings">
              <label>Quality
                <select value={quality} onChange={(event) => {
                  if (videoRef.current?.readyState) positionRef.current = videoRef.current.currentTime;
                  setBuffered(0);
                  setBuffering(wantsPlaybackRef.current);
                  setQuality(event.target.value);
                }}>
                  <option value="auto">Auto</option>
                  <option value="original">Original</option>
                  <option value="360">360p</option>
                  <option value="720">720p</option>
                  <option value="1080">1080p</option>
                </select>
              </label>
              <label>Playback speed
                <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                  {[0.5, 1, 1.25, 1.5, 2].map((value) => <option key={value} value={value}>{value === 1 ? "Normal" : `${value}×`}</option>)}
                </select>
              </label>
              <button className="video-player-settings-done" type="button" onClick={() => {
                settingsButtonRef.current?.focus({ preventScroll: true });
                setSettingsOpen(false);
              }}><Check size={16} /> Done</button>
            </div>
          )}
          {controlError && <p className="video-player-control-error" role="status">{controlError}</p>}
        </>
      ) : (
        <button
          type="button"
          className="video-player-tile"
          disabled={previewOnly}
          onClick={handleTogglePlay}
          onPointerEnter={previewOnly ? undefined : warmStreaming}
          onFocus={previewOnly ? undefined : warmStreaming}
          aria-label={`Play ${label} video`}
        >
          {poster && !posterFailed ? (
            <img src={poster} alt="" className="video-player-poster" loading="lazy" decoding="async" draggable={false} onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              if (naturalWidth && naturalHeight) onAspectRatio?.(naturalWidth / naturalHeight);
            }} onError={() => setPosterFailed(true)} />
          ) : <span className="video-player-fallback" aria-hidden="true" />}
          <span className="video-player-play" aria-hidden="true"><Play size={24} fill="currentColor" /></span>
          <span className="video-player-label" aria-hidden="true">Video</span>
        </button>
      )}
      {onExpand && (
        <button type="button" className="video-player-expand" onClick={() => {
          videoRef.current?.pause();
          onExpand(videoRef.current?.currentTime ?? 0);
        }} aria-label={`Open ${label} video in full viewer`}>
          <Maximize2 size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
