import { ArrowLeft, Search, Users, X } from "lucide-react";
import { Link } from "react-router-dom";
import Avatar from "./Avatar.jsx";

export default function ChatHeader({
  chatName,
  chatIconUrl,
  isGroupConversation,
  otherUser,
  memberCount,
  wsStatus,
  searchOpen,
  onToggleSearch,
  onOpenGroup,
  onBack,
}) {
  return (
    <header className="discuss-chat-head">
      <button
        type="button"
        className="discuss-back"
        onClick={onBack}
        aria-label="Back to conversations"
      >
        <ArrowLeft size={19} aria-hidden="true" />
      </button>

      <Avatar
        user={otherUser}
        name={chatName}
        iconUrl={chatIconUrl}
        isGroup={isGroupConversation}
        size="sm"
      />

      <div className="discuss-chat-who">
        <strong title={chatName}>{chatName}</strong>
        {isGroupConversation ? (
          <span className="muted discuss-chat-sub">
            {memberCount} members
          </span>
        ) : (
          <Link to={`/user/${otherUser?.username ?? ""}`}>
            @{otherUser?.username}
          </Link>
        )}
      </div>

      <span
        className={`discuss-live-dot${wsStatus === "online" ? " online" : ""}`}
        title={
          wsStatus === "online"
            ? "Real-time connected"
            : "Reconnecting to real-time chat…"
        }
        aria-hidden="true"
      />

      {isGroupConversation && (
        <button
          type="button"
          className="discuss-head-btn"
          onClick={onOpenGroup}
          aria-label="Group info and members"
          title="Group info"
        >
          <Users size={18} aria-hidden="true" />
        </button>
      )}

      <button
        type="button"
        className={`discuss-head-btn${searchOpen ? " active" : ""}`}
        onClick={onToggleSearch}
        aria-label={searchOpen ? "Close message search" : "Search messages"}
        aria-expanded={searchOpen}
        title={searchOpen ? "Close search" : "Search messages"}
      >
        {searchOpen ? (
          <X size={18} aria-hidden="true" />
        ) : (
          <Search size={18} aria-hidden="true" />
        )}
      </button>
    </header>
  );
}
