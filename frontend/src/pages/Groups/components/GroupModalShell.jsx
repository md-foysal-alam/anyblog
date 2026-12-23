import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function GroupModalShell({
  title,
  onClose,
  busy = false,
  className = "",
  children,
}) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && !busy) onClose?.();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, busy]);

  return createPortal(
    <div
      className="group-modal-overlay"
      onClick={() => {
        if (!busy) onClose?.();
      }}
    >
      <div
        className={`group-modal ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="group-modal-head">
          <h2>{title}</h2>
          <button
            type="button"
            className="group-icon-btn"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="group-modal-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}
