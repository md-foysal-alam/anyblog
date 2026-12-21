import { Trash2 } from "lucide-react";
import DaySeparator from "./DaySeparator.jsx";
import DeleteConfirm from "./DeleteConfirm.jsx";
import EditMessageBox from "./EditMessageBox.jsx";
import MessageActions from "./MessageActions.jsx";
import MessageMedia from "./MessageMedia.jsx";
import MessageMeta from "./MessageMeta.jsx";
import MessageReactions from "./MessageReactions.jsx";
import ReplyQuote from "./ReplyQuote.jsx";

export default function MessageItem({
  message,
  mine,
  isGroup,
  senderLabel,
  resolveName,
  accountId,
  dayLabel,
  highlighted,
  isEditing,
  editDraft,
  editSaving,
  canModerate,
  reactionPickerOpen,
  confirmDeleteOpen,
  handlers,
}) {
  const deleted = Boolean(message.deletedAt);
  const hasMedia = Boolean(message.mediaUrl && message.mediaType && !deleted);
  const reactions = message.reactions || [];
  const bubbleClassName = [
    "discuss-bubble",
    mine ? "mine" : "",
    message.failed ? "failed" : "",
    deleted ? "deleted" : "",
    hasMedia ? "has-media" : "",
    highlighted ? "highlight" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="discuss-message-group">
      {dayLabel && <DaySeparator label={dayLabel} />}

      <div
        id={`discuss-msg-${message.id}`}
        className={`discuss-bubble-row${mine ? " mine" : ""}`}
      >
        <div className="discuss-bubble-wrap">
          <div className={bubbleClassName}>
            {isGroup && !mine && !deleted && !isEditing && (
              <span className="discuss-bubble-sender">{senderLabel}</span>
            )}

            {message.replyTo && !deleted && (
              <ReplyQuote
                replyTo={message.replyTo}
                resolveName={resolveName}
                onJump={handlers.onJumpToMessage}
              />
            )}

            {isEditing ? (
              <EditMessageBox
                value={editDraft}
                onChange={handlers.onEditDraftChange}
                onSave={() => handlers.onSaveEdit(message)}
                onCancel={handlers.onCancelEdit}
                saving={editSaving}
                hasMedia={Boolean(message.mediaUrl)}
              />
            ) : deleted ? (
              <p className="discuss-bubble-deleted">
                <Trash2 size={13} aria-hidden="true" />
                This message was deleted
              </p>
            ) : (
              <>
                <MessageMedia
                  mediaUrl={message.mediaUrl}
                  mediaType={message.mediaType}
                  onOpenImage={handlers.onOpenImage}
                />
                {message.content && (
                  <p className={hasMedia ? "discuss-bubble-caption" : undefined}>
                    {message.content}
                  </p>
                )}
              </>
            )}

            {!isEditing && (
              <MessageMeta
                message={message}
                mine={mine}
                onRetry={() => handlers.onRetry(message)}
              />
            )}
          </div>

          {reactions.length > 0 && !deleted && (
            <MessageReactions
              reactions={reactions}
              accountId={accountId}
              onToggle={(emoji) => handlers.onToggleReaction(message, emoji)}
            />
          )}

          {!isEditing &&
            !deleted &&
            !message.pending &&
            !message.failed &&
            !confirmDeleteOpen && (
              <MessageActions
                mine={mine}
                canModerate={canModerate}
                pickerOpen={reactionPickerOpen}
                onReply={() => handlers.onReply(message)}
                onTogglePicker={() =>
                  handlers.onToggleReactionPicker(message.id)
                }
                onPickReaction={(emoji) =>
                  handlers.onToggleReaction(message, emoji)
                }
                onEdit={() => handlers.onStartEdit(message)}
                onDelete={() => handlers.onRequestDelete(message)}
              />
            )}

          {confirmDeleteOpen && (
            <DeleteConfirm
              onConfirm={() => handlers.onConfirmDelete(message)}
              onCancel={handlers.onCancelDelete}
            />
          )}
        </div>
      </div>
    </div>
  );
}
