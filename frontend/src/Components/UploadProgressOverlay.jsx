import "./UploadProgressOverlay.css";

export default function UploadProgressOverlay({ progress = 0, label }) {
  const percent = Math.max(0, Math.min(100, Math.round(progress * 100)));

  return (
    <div
      className="upload-progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={label || "Upload progress"}
    >
      <span className="upload-progress-label">{percent}%</span>
      <span className="upload-progress-track">
        <span
          className="upload-progress-fill"
          style={{ width: `${percent}%` }}
        />
      </span>
    </div>
  );
}
