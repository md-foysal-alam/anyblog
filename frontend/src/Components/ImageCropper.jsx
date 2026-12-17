import { useCallback, useEffect, useState } from "react";

import { getCropTransformStyle } from "../api/media.js";
import "./ImageCropper.css";

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

export default function ImageCropper({
  src,
  title = "Adjust image crop",
  aspectRatio = 16 / 9,
  initialPosition,
  onSave,
  onCancel,
}) {
  // The stored crop object carries x, y, zoom and rotation together.
  const [position, setPosition] = useState({
    x: Number(initialPosition?.x ?? 50),
    y: Number(initialPosition?.y ?? 50),
  });
  const [zoom, setZoom] = useState(
    Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, Number(initialPosition?.zoom) || 1)
    )
  );
  const [rotation, setRotation] = useState(
    Number(initialPosition?.rotation) || 0
  );

  const updatePosition = (axis) => (event) => {
    const value = Number(event.target.value);
    setPosition((current) => ({ ...current, [axis]: value }));
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const handleReset = useCallback(() => {
    setPosition({ x: 50, y: 50 });
    setZoom(1);
    setRotation(0);
  }, []);

  // A crop is "active" once user changes any control from defaults.
  const hasCrop =
    zoom !== 1 ||
    rotation !== 0 ||
    position.x !== 50 ||
    position.y !== 50;

  // Match MediaGallery's mode selection:
  //   portrait frame (<1 aspect) + no crop  → contain + blur
  //   else                                  → cover + zoom/rotate
  const isPortrait = Number(aspectRatio) < 1;
  const showContainMode = isPortrait && !hasCrop;

  const handleSave = () => {
    onSave?.({
      x: position.x,
      y: position.y,
      zoom,
      rotation,
      objectPosition: `${position.x}% ${position.y}%`,
      aspectRatio,
      hasCrop,
    });
  };

  return (
    <div
      className="image-cropper-backdrop"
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
        <header className="image-cropper-heading">
          <div>
            <h2 id="image-cropper-title">{title}</h2>
            <p>
              {showContainMode
                ? "Portrait photo is shown in full. Drag the zoom slider to crop."
                : "Position, zoom, and rotate. Live preview matches the feed exactly."}
            </p>
          </div>
          <button
            type="button"
            className="image-cropper-close"
            onClick={onCancel}
            aria-label="Close image crop editor"
          >
            ×
          </button>
        </header>

        <div
          className={`image-cropper-preview ${
            aspectRatio === 1 ? "is-square" : ""
          } ${showContainMode ? "is-contain" : "is-cover"}`}
          style={{
            aspectRatio: String(aspectRatio),
            "--cropper-preview-width": `${480 * aspectRatio}px`,
            "--cropper-preview-width-mobile": `${360 * aspectRatio}px`,
          }}
        >
          {showContainMode && (
            <div
              className="image-cropper-blur"
              style={{ backgroundImage: `url(${src})` }}
              aria-hidden="true"
            />
          )}
          <img
            src={src}
            alt="Image crop preview"
            draggable={false}
            style={
              showContainMode
                ? { objectFit: "contain" }
                : {
                    objectPosition: `${position.x}% ${position.y}%`,
                  ...getCropTransformStyle({
                    zoom,
                    rotation,
                    aspectRatio,
                    origin: `${position.x}% ${position.y}%`,
                  }),
                  }
            }
          />
          <div className="image-cropper-grid" aria-hidden="true">
            <span /><span /><span /><span />
          </div>
        </div>

        <div className="image-cropper-controls">
          <label>
            <span>Zoom — {Math.round(zoom * 100)}%</span>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step="0.01"
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
              aria-label="Zoom level"
            />
          </label>
          <label>
            <span>Vertical position — {position.y}%</span>
            <input
              type="range"
              min="0"
              max="100"
              value={position.y}
              onChange={updatePosition("y")}
              aria-label="Vertical crop position"
            />
          </label>
          <label>
            <span>Horizontal position — {position.x}%</span>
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
            <span>Rotation — {rotation}°</span>
            <input
              type="range"
              min="-180"
              max="180"
              step="1"
              value={rotation}
              onChange={(event) => setRotation(Number(event.target.value))}
              aria-label="Rotation"
            />
          </label>
          <button
            type="button"
            className="image-cropper-reset"
            onClick={handleReset}
          >
            Reset all
          </button>
        </div>

        <div className="image-cropper-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSave}>
            Use this crop
          </button>
        </div>
      </section>
    </div>
  );
}