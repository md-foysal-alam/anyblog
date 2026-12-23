import { memo } from "react";
import Avatar from "./Avatar.jsx";
import {
  displayNameOf,
  formatTime,
  previewOfMessage,
} from "../utils.js";

function ConversationRow({
  conversation,
  accountId,
  isActive,
  isOnline = false,
  onOpen,
}) {
  const isGroup = conversation.type === "group";
  const user = conversation.otherUser;
  const last = conversation.lastMessage;
  const unread = Number(conversation.unreadCount) || 0;
  const preview = last
    ? previewOfMessage(
        last,
        accountId,
        isGroup
          ? last.sender
            ? displayNameOf(last.sender)
            : "Member"
          : ""
      )
    : "Say hello";
  const name = isGroup ? conversation.name || "Group" : displayNameOf(user);
  const time = formatTime(last?.createdAt || conversation.lastMessageAt);

  return (
    <button
      type="button"
      className={`discuss-row${isActive ? " active" : ""}${
        unread > 0 ? " has-unread" : ""
      }`}
      onClick={() => onOpen(conversation)}
      aria-current={isActive ? "true" : undefined}
      data-conversation-id={conversation.id}
    >
      <Avatar
        user={user}
        name={conversation.name}
        iconUrl={conversation.iconUrl}
        isGroup={isGroup}
      />
      <span className="discuss-row-body">
        <span className="discuss-row-top">
          <span className="discuss-row-name">
            {isOnline && (
              <span
                className="discuss-online-dot"
                title="Online"
                aria-label="Online"
              />
            )}
            {name}
          </span>
          {time && <span className="discuss-row-time">{time}</span>}
        </span>
        <span className="discuss-row-bottom">
          <span className="discuss-row-preview">{preview}</span>
          {unread > 0 && (
            <span
              className="discuss-unread"
              title={`${unread} unread ${unread === 1 ? "message" : "messages"}`}
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

export default memo(ConversationRow);
