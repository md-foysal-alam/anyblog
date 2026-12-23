import { useEffect, useState } from "react";
import { Globe, LoaderCircle, Lock, Users, X } from "lucide-react";
import { reelsApi } from "../../../api/reels.js";

const VISIBILITY_OPTIONS = [
  { value: "public", label: "Public", Icon: Globe },
  { value: "followers", label: "Followers", Icon: Users },
  { value: "private", label: "Only me", Icon: Lock },
];

export default function ReelEditModal({ reel, open, token, onClose, onUpdated }) {
  const [caption, setCaption] = useState("");
  const [audioName, setAudioName] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !reel) return;
    setCaption(reel.caption || "");
    setAudioName(reel.audioName || "");
    setVisibility(reel.visibility || "public");
    setSaving(false);
    setError("");
  }, [open, reel]);

  if (!open || !reel) return null;

  const submit = async (event) => {
    event?.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const res = await reelsApi.update(
        reel.id,
        {
          caption: caption.trim(),
          audioName: audioName.trim() || null,
          visibility,
        },
        token
      );
      const updated = res?.data?.reel ?? res?.reel;
      onUpdated?.(updated || { ...reel, caption, audioName, visibility });
    } catch (err) {
      setError(err?.message || "Couldn't update the reel.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="reel-modal-backdrop"
      onClick={() => {
        if (!saving) onClose?.();
      }}
    >
      <div
        className="reel-modal reel-edit-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Edit reel"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="reel-modal-head">
          <div>
            <h2>Edit reel</h2>
            <p>Update the caption, audio name or visibility.</p>
          </div>
          <button
            type="button"
            className="reel-icon-btn dark"
            onClick={onClose}
            disabled={saving}
            aria-label="Close edit reel"
          >
            <X size={20} />
          </button>
        </header>

        <form className="reel-modal-body" onSubmit={submit}>
          {error && (
            <p className="reel-modal-error" role="alert">
              {error}
            </p>
          )}

          <label className="reel-field">
            <span>Caption</span>
            <textarea
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              maxLength={2200}
              rows={4}
              disabled={saving}
            />
            <small>{caption.length}/2200</small>
          </label>

          <label className="reel-field">
            <span>Audio name</span>
            <input
              type="text"
              value={audioName}
              onChange={(event) => setAudioName(event.target.value)}
              maxLength={120}
              placeholder="Original audio"
              disabled={saving}
            />
          </label>

          <div className="reel-field">
            <span>Who can see this reel?</span>
            <div className="reel-visibility-options">
              {VISIBILITY_OPTIONS.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  className={visibility === value ? "active" : ""}
                  onClick={() => setVisibility(value)}
                  disabled={saving}
                >
                  <Icon size={14} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <footer className="reel-modal-foot">
            <button
              type="button"
              className="reel-small-btn"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="reel-small-btn primary" disabled={saving}>
              {saving && <LoaderCircle className="spin" size={16} />}
              {saving ? "Saving…" : "Save changes"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
