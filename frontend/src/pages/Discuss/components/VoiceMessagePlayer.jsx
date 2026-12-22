import { useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { formatDuration } from "../utils.js";

const WAVE_BARS = [
  10, 16, 22, 14, 26, 18, 30, 22, 16, 28, 34, 20,
  14, 24, 30, 18, 12, 22, 28, 16, 20, 12, 18, 10,
];

/**
 * Messenger-style voice note: circular play button, waveform seek bar with a
 * played-state fill, and elapsed/total duration.
 */
export default function VoiceMessagePlayer({ src }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const readDuration = (audio) => {
    if (Number.isFinite(audio.duration)) setDuration(audio.duration);
  };

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        setPlaying(false);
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
    const ratio = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / rect.width)
    );
    audio.currentTime = ratio * audio.duration;
    setCurrentTime(audio.currentTime);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const total = duration > 0 ? duration : 0;

  return (
    <div className="discuss-voice">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(event) => readDuration(event.currentTarget)}
        onDurationChange={(event) => readDuration(event.currentTarget)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
      />
      <button
        type="button"
        className="discuss-voice-play"
        onClick={toggle}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
        title={playing ? "Pause" : "Play"}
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
