import { useState } from "react";

import "./ImageCropper.css";

export default function ImageCropper({
  src,
  title = "Adjust image crop",
  aspectRatio,
  initialPosition,
  onSave,
  onCancel,
}) {
  const [position, setPosition] = useState(
    initialPosition || { x: 50, y: 50 }
  );

  const updatePosition = (axis) => (event) => {
    const value = Number(event.target.value);
    setPosition((current) => ({ ...current, [axis]: value }));
  };

  return (
    <div
      className="image-cropper-backdrop"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        className="image-cropper-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="image-cropper-title"
      >
        <div className="image-cropper-heading">
          <div>
            <h2 id="image-cropper-title">{title}</h2>
            <p>Adjust the crop position. The image proportions stay intact.</p>
          </div>
          <button
            type="button"
            className="image-cropper-close"
            onClick={onCancel}
            aria-label="Close image crop editor"
          >
            ×
          </button>
        </div>

        <div
          className={`image-cropper-preview ${
            aspectRatio === 1 ? "is-square" : ""
          }`}
          style={{ aspectRatio: String(aspectRatio) }}
        >
          <img
            src={src}
            alt="Image crop preview"
            style={{
              objectPosition: `${position.x}% ${position.y}%`,
            }}
          />
        </div>

        <div className="image-cropper-controls">
          <label>
            <span>Horizontal position</span>
            <input
              type="range"
              min="0"
              max="100"
              value={position.x}
              onChange={updatePosition("x")}
              aria-label="Horizontal crop position"
            />
          </label>
          <label>
            <span>Vertical position</span>
            <input
              type="range"
              min="0"
              max="100"
              value={position.y}
              onChange={updatePosition("y")}
              aria-label="Vertical crop position"
            />
          </label>
          <button
            type="button"
            className="image-cropper-reset"
            onClick={() => setPosition({ x: 50, y: 50 })}
          >
            Reset to center
          </button>
        </div>

        <div className="image-cropper-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSave(position)}
          >
            Use this crop
          </button>
        </div>
      </section>
    </div>
  );
}
