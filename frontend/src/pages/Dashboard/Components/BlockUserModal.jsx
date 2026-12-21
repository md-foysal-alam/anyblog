import { useEffect } from "react";
import { Ban } from "lucide-react";
import ModalShell from "./ModalShell.jsx";
import { getAvatarUrl } from "./helpers.js";

export default function BlockUserModal({
  person,
  onClose,
  onConfirm,
  busy = false,
  error = "",
}) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const username = person?.username || "";
  const displayName = person?.displayName || username || "this user";

  return (
    <ModalShell onClose={busy ? undefined : onClose} size="modal-sm">
      <div className="modal-head block-user-head">
        <h3>Block {displayName}?</h3>
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
        >
          ✕
        </button>
      </div>

      <div className="modal-body">
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="block-user-preview">
          <img
            src={getAvatarUrl(person)}
            alt=""
            className="connection-avatar"
            loading="lazy"
          />
          <span className="connection-info">
            <span className="connection-name">{displayName}</span>
            {username && (
              <span className="connection-handle">@{username}</span>
            )}
          </span>
        </div>

        <p className="modal-text">
          They won't be able to follow you or interact with your posts, and
          their stories will be hidden from your feed. Any follow between you
          two will be removed.
        </p>
        <p className="modal-text muted">
          You can unblock them anytime from Settings.
        </p>
      </div>

      <div className="modal-foot">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onClose}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={onConfirm}
          disabled={busy}
        >
          <Ban size={16} aria-hidden="true" />
          {busy ? "Blocking…" : "Block"}
        </button>
      </div>
    </ModalShell>
  );
}
