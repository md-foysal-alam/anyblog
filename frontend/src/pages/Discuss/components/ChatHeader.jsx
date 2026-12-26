import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  EllipsisVertical,
  Search,
  Trash2,
  Users,
  Video,
} from "lucide-react";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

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

      <button
        type="button"
        className="discuss-meeting-btn"
        onClick={onStartMeeting}
        disabled={meetingBusy || !onStartMeeting}
        aria-label="Start a video meeting"
        title="Start a video meeting"
      >
        <Video size={16} aria-hidden="true" />
        <span>{meetingBusy ? "Starting…" : "Meeting"}</span>
      </button>

      <div className="discuss-head-menu" ref={menuRef}>
        <button
          type="button"
          className={`discuss-head-btn${
            menuOpen || searchOpen ? " active" : ""
          }`}
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="Chat options"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="Chat options"
        >
          <EllipsisVertical size={18} aria-hidden="true" />
        </button>

        {menuOpen && (
          <div className="discuss-head-menu-popover" role="menu">
            <button
              type="button"
              role="menuitem"
              className="discuss-head-menu-item"
              onClick={() => {
                closeMenu();
                onToggleSearch?.();
              }}
            >
              <Search size={15} aria-hidden="true" />
              {searchOpen ? "Close search" : "Search messages"}
            </button>

            {isGroupConversation
              ? onOpenGroup && (
                  <button
                    type="button"
                    role="menuitem"
                    className="discuss-head-menu-item"
                    onClick={() => {
                      closeMenu();
                      onOpenGroup();
                    }}
                  >
                    <Users size={15} aria-hidden="true" />
                    Group info
                  </button>
                )
              : onDeleteConversation && (
                  <button
                    type="button"
                    role="menuitem"
                    className="discuss-head-menu-item danger"
                    onClick={() => {
                      closeMenu();
                      onDeleteConversation();
                    }}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Delete chat
                  </button>
                )}
          </div>
        )}
      </div>
    </header>
  );
}
