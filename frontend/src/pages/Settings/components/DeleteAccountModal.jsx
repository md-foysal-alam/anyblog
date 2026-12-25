import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Trash2 } from "lucide-react";

export default function DeleteAccountModal({
  onClose,
  onConfirm,
  busy = false,
  error = "",
}) {
  const [password, setPassword] = useState("");

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && !busy) onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!password || busy) return;
    onConfirm?.(password);
  };

  return createPortal(
    <div
      className="settings-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose?.();
      }}
    >
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
      >
        <div className="settings-modal-head">
          <div>
            <h3 id="delete-account-title">Delete your account?</h3>
            <p className="muted">
              This permanently removes your profile, posts, reels, comments,
              and sessions.
            </p>
          </div>
          <button
            type="button"
            className="settings-modal-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Close delete account dialog"
          >
            ✕
          </button>
        </div>

        <form className="settings-modal-body" onSubmit={handleSubmit}>
          {error && (
            <p className="global-settings-alert" role="alert">
              {error}
            </p>
          )}
          <label className="global-settings-field">
            <span>Confirm your password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              autoFocus
              disabled={busy}
            />
          </label>
          <p className="global-settings-note muted">
            This action cannot be undone.
          </p>
          <div className="settings-modal-foot">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-danger"
              disabled={busy || !password}
            >
              <Trash2 size={15} aria-hidden="true" />
              {busy ? "Deleting…" : "Delete account"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
