export default function EditMessageBox({
  value,
  onChange,
  onSave,
  onCancel,
  saving,
  hasMedia,
}) {
  return (
    <div className="discuss-edit-box">
      <textarea
        className="discuss-edit-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            onSave();
          } else if (event.key === "Escape") {
            onCancel();
          }
        }}
        rows={2}
        maxLength={4000}
        autoFocus
        aria-label="Edit message"
        placeholder={hasMedia ? "Add a caption…" : "Edit message"}
      />
      <div className="discuss-edit-actions">
        <button
          type="button"
          className="discuss-mini-btn"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
        <button
          type="button"
          className="discuss-mini-btn primary"
          onClick={onSave}
          disabled={saving || (!value.trim() && !hasMedia)}
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
