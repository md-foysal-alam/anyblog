import { useEffect } from "react";
import { X } from "lucide-react";

/**
 * Shared shell for the reel create/edit dialogs.
 * Handles backdrop close, Escape close and the shared header chrome so both
 * modals stay visually identical. Consumers render their own <form> body.
 */
export default function ReelModal({
  title,
  subtitle,
  ariaLabel,
  onClose,
  busy = false,
  size = "",
  children,
}) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && !busy) onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  return (
    <div
      className="reel-modal-backdrop"
      onClick={() => {
        if (!busy) onClose?.();
      }}
    >
      <div
        className={`reel-modal${size ? ` ${size}` : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel || title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="reel-modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            type="button"
            className="reel-icon-btn dark"
            onClick={onClose}
            disabled={busy}
            aria-label={`Close ${String(title || "dialog").toLowerCase()}`}
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
