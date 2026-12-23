import { memo } from "react";
import { MessageSquareMore } from "lucide-react";
import MessageItem from "./MessageItem.jsx";
import MessageSkeleton from "./MessageSkeleton.jsx";
import TypingIndicator from "./TypingIndicator.jsx";
import { dayKeyOf, formatDayLabel } from "../utils.js";

function MessageList({
  messages,
  visibleMessages,
  loadingMessages,
  hasMore,
  loadingMore,
  chatQuery,
  searchLoading = false,
  chatSearch,
  isGroup,
  chatName,
  typingLabel,
  canModerate,
  accountId,
  resolveName,
  resolveSender,
  highlightId,
  editingId,
  editDraft,
  editSaving,
  reactionPickerId,
  confirmDeleteId,
  messagesRef,
  messagesEndRef,
  onScroll,
  onLoadOlder,
  handlers,
}) {
  return (
    <div
      className="discuss-messages"
      ref={messagesRef}
      onScroll={onScroll}
      role="log"
      aria-label="Messages"
    >
      {loadingMessages && <MessageSkeleton />}

      {!loadingMessages && hasMore && !chatQuery && (
        <div className="discuss-more">
          <button
            type="button"
            className="discuss-more-btn"
            onClick={onLoadOlder}
            disabled={loadingMore}
          >
            {loadingMore ? "Loading older messages…" : "Load older messages"}
          </button>
        </div>
      )}

      {!loadingMessages && messages.length === 0 && (
        <div className="discuss-messages-empty">
          <span className="discuss-messages-empty-icon" aria-hidden="true">
            <MessageSquareMore size={22} />
          </span>
          <p className="muted">
            {isGroup
              ? `No messages yet. Start the conversation in ${chatName}.`
              : `No messages yet. Say hi to ${chatName}.`}
          </p>
        </div>
      )}

      {!loadingMessages &&
        messages.length > 0 &&
        chatQuery &&
        !searchLoading &&
        visibleMessages.length === 0 && (
          <div className="discuss-messages-empty">
            <p className="muted">
              No messages match “{chatSearch.trim()}”.
            </p>
          </div>
        )}

      {visibleMessages.map((message, index) => {
        const mine = message.senderId === accountId;
        const previousMessage = visibleMessages[index - 1];
        const sameDayAsPrevious =
          previousMessage &&
          dayKeyOf(previousMessage.createdAt) === dayKeyOf(message.createdAt);
        const showDaySeparator = !previousMessage || !sameDayAsPrevious;
        const sameSenderAsPrevious = Boolean(
          previousMessage &&
            sameDayAsPrevious &&
            previousMessage.senderId === message.senderId
        );
        const senderLabel =
          isGroup && !mine
            ? resolveName(message.senderId, message.sender)
            : "";
        const showSender = isGroup && !mine && !sameSenderAsPrevious;
        const senderUser = showSender
          ? resolveSender?.(message.senderId, message.sender) || {
              displayName: senderLabel,
            }
          : null;

        return (
          <MessageItem
            key={message.id}
            message={message}
            mine={mine}
            isGroup={isGroup}
            senderLabel={senderLabel}
            senderUser={senderUser}
            showSender={showSender}
            sameSenderAsPrevious={sameSenderAsPrevious}
            resolveName={resolveName}
            accountId={accountId}
            dayLabel={
              showDaySeparator ? formatDayLabel(message.createdAt) : null
            }
            highlighted={highlightId === message.id}
            isEditing={editingId === message.id}
            editDraft={editingId === message.id ? editDraft : ""}
            editSaving={editingId === message.id ? editSaving : false}
            canModerate={canModerate}
            reactionPickerOpen={reactionPickerId === message.id}
            confirmDeleteOpen={confirmDeleteId === message.id}
            handlers={handlers}
          />
        );
      })}

      {typingLabel && <TypingIndicator label={typingLabel} />}
      <div ref={messagesEndRef} />
    </div>
  );
}

export default memo(MessageList);
