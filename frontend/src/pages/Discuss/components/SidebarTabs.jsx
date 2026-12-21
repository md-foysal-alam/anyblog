import { MessageSquare, Plus, Users } from "lucide-react";
import { SIDEBAR_TABS } from "../constants.js";

export default function SidebarTabs({
  tab,
  onTabChange,
  hasUnread,
  contactCount,
  onNewGroup,
}) {
  const chatsActive = tab === SIDEBAR_TABS.CHATS;
  const peopleActive = tab === SIDEBAR_TABS.PEOPLE;

  return (
    <div className="discuss-tabs" role="tablist" aria-label="Discuss sections">
      <button
        type="button"
        role="tab"
        aria-selected={chatsActive}
        className={`discuss-tab${chatsActive ? " active" : ""}`}
        onClick={() => onTabChange(SIDEBAR_TABS.CHATS)}
      >
        <MessageSquare size={14} aria-hidden="true" />
        Chats
        {hasUnread && (
          <span
            className="discuss-tab-dot"
            title="Unread messages"
            aria-hidden="true"
          />
        )}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={peopleActive}
        className={`discuss-tab${peopleActive ? " active" : ""}`}
        onClick={() => onTabChange(SIDEBAR_TABS.PEOPLE)}
      >
        <Users size={14} aria-hidden="true" />
        People
        <span className="discuss-tab-count">{contactCount}</span>
      </button>
      <button
        type="button"
        className="discuss-new-group-btn"
        onClick={onNewGroup}
        aria-label="Create a new group"
        title="New group"
      >
        <Plus size={14} aria-hidden="true" />
        <span>New group</span>
      </button>
    </div>
  );
}
