import { useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { getPlayableAudioUrl } from "../../../api/mediaUrl.js";
import { formatDuration } from "../utils.js";

const WAVE_BARS = [
  10, 16, 22, 14, 26, 18, 30, 22, 16, 28, 34, 20,
  14, 24, 30, 18, 12, 22, 28, 16, 20, 12, 18, 10,
];

/**
 * Some mobile browsers (notably iOS Safari) cannot decode WebM/Opus voice
 * notes recorded on other devices. When the browser reports no support for
 * the source format, ask Cloudinary for a broadly compatible MP3 instead.
 */
const pickPlayableAudioSource = (src) => {
  const url = String(src ?? "");
  if (!/\.(webm|ogg|opus)(?:[?#]|$)/i.test(url)) return url;
  if (typeof document === "undefined") return url;

  const probe = document.createElement("audio");
  const supported =
    probe.canPlayType('audio/webm;codecs="opus"') ||
    probe.canPlayType("audio/webm") ||
    probe.canPlayType('audio/ogg;codecs="opus"') ||
    probe.canPlayType("audio/ogg");
  if (supported) return url;

  return getPlayableAudioUrl(url);
};

/**
 * Messenger-style voice note: circular play button, waveform seek bar with a
 * played-state fill, and elapsed/total duration.
 */
export default function VoiceMessagePlayer({ src }) {
  const audioRef = useRef(null);
  const [source, setSource] = useState(() => pickPlayableAudioSource(src));
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playError, setPlayError] = useState(false);
  const fallbackTriedRef = useRef(source !== src);

  const readDuration = (audio) => {
    if (Number.isFinite(audio.duration)) setDuration(audio.duration);
  };

  const tryFallbackSource = () => {
    if (fallbackTriedRef.current) return false;
    const fallback = getPlayableAudioUrl(src);
    if (!fallback || fallback === source) return false;
    fallbackTriedRef.current = true;
    setSource(fallback);
    return true;
  };

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      setPlayError(false);
      try {
        await audio.play();
      } catch {
        if (tryFallbackSource()) {
          // Retry once with the transcoded source for mobile browsers that
          // rejected the original codec.
          requestAnimationFrame(() => {
            const nextAudio = audioRef.current;
            if (!nextAudio) return;
            nextAudio.load();
            nextAudio.play().catch(() => {
              setPlaying(false);
              setPlayError(true);
            });
          });
        } else {
          setPlaying(false);
          setPlayError(true);
        }
      }
    } else {
      audio.pause();
    }
  };

  const seek = (event) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const clientX = event.touches?.[0]?.clientX ?? event.clientX;
    const ratio = Math.min(
      1,
      Math.max(0, (clientX - rect.left) / rect.width)
    );
    audio.currentTime = ratio * audio.duration;
    setCurrentTime(audio.currentTime);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const total = duration > 0 ? duration : 0;

  return (
    <div className={`discuss-voice${playError ? " has-error" : ""}`}>
      <audio
        ref={audioRef}
        src={source}
        preload="auto"
        playsInline
        onLoadedMetadata={(event) => readDuration(event.currentTarget)}
        onDurationChange={(event) => readDuration(event.currentTarget)}
        onCanPlay={() => setPlayError(false)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => {
          setPlaying(true);
          setPlayError(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => {
          // Try the MP3 fallback automatically when the first source fails.
          if (!playing && tryFallbackSource()) return;
          setPlaying(false);
          setPlayError(true);
        }}
      />
      <button
        type="button"
        className="discuss-voice-play"
        onClick={toggle}
        aria-label={
          playError
            ? "Retry voice message"
            : playing
              ? "Pause voice message"
              : "Play voice message"
        }
        title={
          playError ? "Couldn't play — tap to retry" : playing ? "Pause" : "Play"
        }
      >
        {playing ? (
          <Pause size={15} fill="currentColor" aria-hidden="true" />
        ) : (
          <Play size={15} fill="currentColor" aria-hidden="true" />
        )}
      </button>

      <div className="discuss-voice-body">
        <button
          type="button"
          className="discuss-voice-bars"
          onClick={seek}
          aria-label="Seek in voice message"
          title="Seek"
        >
          {WAVE_BARS.map((height, index) => (
            <span
              key={index}
              className={`discuss-voice-bar${
                index / (WAVE_BARS.length - 1) <= progress ? " played" : ""
              }`}
              style={{ height: `${height}px` }}
            />
          ))}
        </button>
        <span className="discuss-voice-time">
          {formatDuration(currentTime > 0 ? currentTime : total)}
        </span>
      </div>
    </div>
  );
}
