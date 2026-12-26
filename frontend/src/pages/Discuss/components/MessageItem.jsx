import { memo, useCallback, useEffect, useRef } from "react";
import { Trash2 } from "lucide-react";
import Avatar from "./Avatar.jsx";
import DaySeparator from "./DaySeparator.jsx";
import DeleteConfirm from "./DeleteConfirm.jsx";
import EditMessageBox from "./EditMessageBox.jsx";
import BubbleActionMenu from "./BubbleActionMenu.jsx";
import MessageMedia from "./MessageMedia.jsx";
import MessageMeta from "./MessageMeta.jsx";
import MessageReactions from "./MessageReactions.jsx";
import ReplyQuote from "./ReplyQuote.jsx";
import { splitLinks } from "../utils.js";

const LONG_PRESS_MS = 500;
const LONG_PRESS_MOVE_TOLERANCE = 10;

function MessageItem({
  message,
  mine,
  isGroup,
  senderLabel,
  senderUser,
  showSender,
  sameSenderAsPrevious,
  sameSenderAsNext = false,
  resolveName,
  accountId,
  dayLabel,
  highlighted,
  isEditing,
  editDraft,
  editSaving,
  canModerate,
  menuOpen = false,
  reactionPickerOpen,
  confirmDeleteOpen,
  handlers,
}) {
  const deleted = Boolean(message.deletedAt);
  const hasMedia = Boolean(message.mediaUrl && message.mediaType && !deleted);
  const reactions = message.reactions || [];
  const canShowActions =
    !isEditing &&
    !deleted &&
    !message.pending &&
    !message.failed &&
    !confirmDeleteOpen;

  const longPressTimerRef = useRef(null);
  const longPressStartRef = useRef(null);
  const longPressTriggeredRef = useRef(false);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  }, []);

  useEffect(() => cancelLongPress, [cancelLongPress]);

  const handlePointerDown = (event) => {
    longPressTriggeredRef.current = false;
    if (!canShowActions) return;
    if (event.pointerType === "mouse") return;
    if (event.button !== undefined && event.button !== 0) return;
    if (
      event.target.closest?.(
        "a, button, input, textarea, select, video, audio"
      )
    ) {
      return;
    }

    cancelLongPress();
    longPressStartRef.current = { x: event.clientX, y: event.clientY };
    longPressTimerRef.current = setTimeout(() => {
      longPressTimerRef.current = null;
      longPressStartRef.current = null;
      longPressTriggeredRef.current = true;
      try {
        navigator.vibrate?.(10);
      } catch {
        /* Haptics are optional. */
      }
      handlers.onOpenMenu(message.id);
    }, LONG_PRESS_MS);
  };

  const handleBubbleClick = (event) => {
    if (!canShowActions) return;
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    if (event.defaultPrevented) return;
    if (
      event.target.closest?.(
        "a, button, input, textarea, select, label, video, audio"
      )
    ) {
      return;
    }
    // Clicking plain message content or its timestamp/receipt toggles the
    // action menu as well, so the tick/read-receipt area is never a dead zone.
    if (window.getSelection?.().toString()) return;
    handlers.onToggleMenu(message.id);
  };

  const handlePointerMove = (event) => {
    const start = longPressStartRef.current;
    if (!start) return;
    if (
      Math.hypot(event.clientX - start.x, event.clientY - start.y) >
      LONG_PRESS_MOVE_TOLERANCE
    ) {
      cancelLongPress();
    }
  };

  const handleContextMenu = (event) => {
    if (!canShowActions) return;
    // Touch browsers fire contextmenu on long press; replace the native
    // callout with our own action menu.
    if (window.matchMedia?.("(hover: none)").matches) {
      event.preventDefault();
      cancelLongPress();
      handlers.onOpenMenu(message.id);
    }
  };

  const bubbleClassName = [
    "discuss-bubble",
    mine ? "mine" : "",
    message.failed ? "failed" : "",
    deleted ? "deleted" : "",
    hasMedia ? "has-media" : "",
    sameSenderAsPrevious ? "same-prev" : "",
    sameSenderAsNext ? "same-next" : "",
    menuOpen ? "menu-open" : "",
    highlighted ? "highlight" : "",
  ]
    .filter(Boolean)
    .join(" ");

  // Rendered inside the meta row (next to the timestamp) so the trigger never
  // covers message text, media or voice waveforms and never shifts the layout.
  const actionMenu = canShowActions ? (
    <BubbleActionMenu
      open={menuOpen}
      pickerOpen={Boolean(menuOpen && reactionPickerOpen)}
      mine={mine}
      canModerate={canModerate}
      copyText={message.content || ""}
      onToggle={() => handlers.onToggleMenu(message.id)}
      onClose={handlers.onCloseMenu}
      onReply={() => handlers.onReply(message)}
      onForward={() => handlers.onForward(message)}
      onTogglePicker={() => handlers.onToggleReactionPicker(message.id)}
      onPickReaction={(emoji) => handlers.onToggleReaction(message, emoji)}
      onEdit={() => handlers.onStartEdit(message)}
      onDelete={() => handlers.onRequestDelete(message)}
    />
  ) : null;

  return (
    <div
      className={`discuss-message-group${
        sameSenderAsPrevious ? " same-sender" : ""
      }${sameSenderAsNext ? " has-next" : ""}${dayLabel ? " has-day" : ""}`}
    >
      {dayLabel && <DaySeparator label={dayLabel} />}

      <div
        id={`discuss-msg-${message.id}`}
        className={`discuss-bubble-row${mine ? " mine" : ""}${
          isGroup && !mine ? " has-avatar" : ""
        }${showSender ? " shows-avatar" : ""}`}
      >
        {isGroup && !mine && showSender && (
          <span className="discuss-bubble-avatar">
            <Avatar user={senderUser} size="sm" />
          </span>
        )}

        <div
          className={`discuss-bubble-wrap${hasMedia ? " has-media" : ""}${
            menuOpen ? " menu-open" : ""
          }`}
        >
          <div
            className={bubbleClassName}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={cancelLongPress}
            onPointerCancel={cancelLongPress}
            onContextMenu={handleContextMenu}
            onClick={handleBubbleClick}
          >
            {isGroup && !mine && !deleted && !isEditing && showSender && (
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
                  <p
                    className={
                      hasMedia
                        ? "discuss-bubble-caption"
                        : "discuss-bubble-text"
                    }
                  >
                    {splitLinks(message.content).map((part, index) =>
                      part.type === "link" ? (
                        <a
                          key={`${index}-${part.value}`}
                          href={part.value}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="discuss-message-link"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {part.value}
                        </a>
                      ) : (
                        <span key={index}>{part.value}</span>
                      )
                    )}
                  </p>
                )}
              </>
            )}

            {!isEditing && (
              <MessageMeta
                message={message}
                mine={mine}
                isGroup={isGroup}
                onRetry={() => handlers.onRetry(message)}
                actions={actionMenu}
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

export default memo(MessageItem);
