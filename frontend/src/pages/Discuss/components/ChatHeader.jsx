import { ArrowLeft, Search, Trash2, Users, Video, X } from "lucide-react";
import { Link } from "react-router-dom";
import Avatar from "./Avatar.jsx";

export default function ChatHeader({
  chatName,
  chatIconUrl,
  isGroupConversation,
  otherUser,
  memberCount,
  wsStatus,
  otherOnline = false,
  searchOpen,
  onToggleSearch,
  onOpenGroup,
  onBack,
  onDeleteConversation,
  onStartMeeting,
  meetingBusy = false,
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
          <span className="discuss-chat-handle">
            {otherOnline && (
              <span
                className="discuss-online-dot"
                title="Online"
                aria-label="Online"
              />
            )}
            <Link to={`/user/${otherUser?.username ?? ""}`}>
              @{otherUser?.username}
            </Link>
          </span>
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

      {onStartMeeting && (
        <button
          type="button"
          className="discuss-meeting-btn"
          onClick={onStartMeeting}
          disabled={meetingBusy}
          aria-label="Start a video meeting"
          title="Start a video meeting"
        >
          <Video size={16} aria-hidden="true" />
          <span>{meetingBusy ? "Starting…" : "Meeting"}</span>
        </button>
      )}

      {isGroupConversation ? (
        <button
          type="button"
          className="discuss-head-btn"
          onClick={onOpenGroup}
          aria-label="Group info and members"
          title="Group info"
        >
          <Users size={18} aria-hidden="true" />
        </button>
      ) : (
        onDeleteConversation && (
          <button
            type="button"
            className="discuss-head-btn"
            onClick={onDeleteConversation}
            aria-label="Delete conversation"
            title="Delete chat"
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        )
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
