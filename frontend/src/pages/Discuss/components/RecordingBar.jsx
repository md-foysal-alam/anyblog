import { Square, Trash2 } from "lucide-react";
import { formatDuration } from "../utils.js";

export default function RecordingBar({ seconds, onCancel, onStop }) {
  return (
    <div className="discuss-recording" role="status" aria-live="polite">
      <span className="discuss-recording-dot" aria-hidden="true" />
      <span className="discuss-recording-time">
        Recording {formatDuration(seconds)}
      </span>
      <button
        type="button"
        className="discuss-mini-btn"
        onClick={onCancel}
        title="Discard recording"
      >
        <Trash2 size={12} aria-hidden="true" />
        Cancel
      </button>
      <button
        type="button"
        className="btn btn-primary discuss-send"
        onClick={onStop}
        aria-label="Stop recording and attach voice message"
        title="Stop recording"
      >
        <Square size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
