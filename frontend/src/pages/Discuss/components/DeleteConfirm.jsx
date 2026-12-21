export default function DeleteConfirm({ onConfirm, onCancel }) {
  return (
    <div
      className="discuss-delete-confirm"
      role="group"
      aria-label="Confirm delete message"
    >
      <span>Delete this message?</span>
      <button
        type="button"
        className="discuss-mini-btn danger"
        onClick={onConfirm}
      >
        Delete
      </button>
      <button
        type="button"
        className="discuss-mini-btn"
        onClick={onCancel}
      >
        Cancel
      </button>
    </div>
  );
}
