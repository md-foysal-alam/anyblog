import { Pencil, Reply, SmilePlus, Trash2 } from "lucide-react";
import EmojiPicker from "./EmojiPicker.jsx";

export default function MessageActions({
  mine,
  canModerate,
  pickerOpen,
  onReply,
  onTogglePicker,
  onPickReaction,
  onEdit,
  onDelete,
}) {
  return (
    <div
      className="discuss-bubble-actions"
      role="toolbar"
      aria-label="Message actions"
    >
      <button
        type="button"
        className="discuss-action-btn"
        onClick={onReply}
        aria-label="Reply to message"
        title="Reply"
      >
        <Reply size={14} aria-hidden="true" />
      </button>

      <span className="discuss-react-wrap">
        <button
          type="button"
          className="discuss-action-btn"
          onClick={onTogglePicker}
          aria-label="React to message"
          title="React"
          aria-expanded={pickerOpen}
        >
          <SmilePlus size={14} aria-hidden="true" />
        </button>
        {pickerOpen && <EmojiPicker onPick={onPickReaction} />}
      </span>

      {mine && (
        <button
          type="button"
          className="discuss-action-btn"
          onClick={onEdit}
          aria-label="Edit message"
          title="Edit"
        >
          <Pencil size={14} aria-hidden="true" />
        </button>
      )}

      {(mine || canModerate) && (
        <button
          type="button"
          className="discuss-action-btn danger"
          onClick={onDelete}
          aria-label="Delete message"
          title={mine ? "Delete" : "Delete as group admin"}
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
