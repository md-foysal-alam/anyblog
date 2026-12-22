import { Send, Trash2 } from "lucide-react";
import { formatDuration } from "../utils.js";

const WAVE_BARS = [8, 14, 20, 12, 18, 10, 16, 22, 13, 9, 17, 11, 19, 13];

/**
 * Messenger-style recording bar: delete button, red dot + live timer,
 * animated waveform and a circular primary send button.
 */
export default function RecordingBar({ seconds, onCancel, onStop }) {
  return (
    <div className="discuss-recording" role="status" aria-live="polite">
      <button
        type="button"
        className="discuss-recording-cancel"
        onClick={onCancel}
        aria-label="Cancel recording"
        title="Discard recording"
      >
        <Trash2 size={17} aria-hidden="true" />
      </button>

      <span className="discuss-recording-dot" aria-hidden="true" />
      <span className="discuss-recording-time">{formatDuration(seconds)}</span>

      <span className="discuss-recording-wave" aria-hidden="true">
        {WAVE_BARS.map((height, index) => (
          <span
            key={index}
            style={{
              height: `${height}px`,
              animationDelay: `${index * 0.07}s`,
            }}
          />
        ))}
      </span>

      <button
        type="button"
        className="btn btn-primary discuss-send discuss-recording-send"
        onClick={onStop}
        aria-label="Stop recording and attach voice message"
        title="Send voice message"
      >
        <Send size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
