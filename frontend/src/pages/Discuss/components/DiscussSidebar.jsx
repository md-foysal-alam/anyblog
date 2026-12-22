import { SIDEBAR_TABS } from "../constants.js";
import ConnectionStatus from "./ConnectionStatus.jsx";
import ConversationList from "./ConversationList.jsx";
import PeopleList from "./PeopleList.jsx";
import SidebarSearch from "./SidebarSearch.jsx";
import SidebarTabs from "./SidebarTabs.jsx";

export default function DiscussSidebar({
  hasActiveChat,
  wsStatus,
  search,
  onSearchChange,
  tab,
  onTabChange,
  onNewGroup,
  listError,
  peopleFilter,
  onPeopleFilterChange,
  conversations,
  visibleConversations,
  loadingConversations,
  contacts,
  visibleContacts,
  loadingContacts,
  accountId,
  activeConversationId,
  onOpenConversation,
  onStartConversation,
  onFindPeople,
  onlineIds,
}) {
  const searchQuery = search.trim().toLowerCase();
  const hasUnread = conversations.some(
    (conversation) => Number(conversation.unreadCount) > 0
  );

  return (
    <aside
      className={`discuss-sidebar${hasActiveChat ? " has-active-chat" : ""}`}
      aria-label="Conversations and people"
    >
      <div className="discuss-sidebar-head">
        <div className="discuss-sidebar-title">
          <h1 className="discuss-title">Discuss</h1>
          <p className="muted discuss-subtitle">Followers &amp; following</p>
        </div>
        <ConnectionStatus status={wsStatus} />
      </div>

      <SidebarSearch value={search} onChange={onSearchChange} />

      <SidebarTabs
        tab={tab}
        onTabChange={onTabChange}
        hasUnread={hasUnread}
        contactCount={contacts.length}
        onNewGroup={onNewGroup}
      />

      {listError && (
        <p className="alert alert-error discuss-list-error" role="alert">
          {listError}
        </p>
      )}

      {tab === SIDEBAR_TABS.CHATS ? (
        <ConversationList
          loading={loadingConversations}
          conversations={conversations}
          visibleConversations={visibleConversations}
          searchQuery={searchQuery}
          sidebarSearch={search}
          accountId={accountId}
          activeId={activeConversationId}
          onOpenConversation={onOpenConversation}
          onFindPeople={onFindPeople}
          onlineIds={onlineIds}
        />
      ) : (
        <PeopleList
          contacts={contacts}
          visibleContacts={visibleContacts}
          loading={loadingContacts}
          filter={peopleFilter}
          onFilterChange={onPeopleFilterChange}
          searchQuery={searchQuery}
          sidebarSearch={search}
          onStartConversation={onStartConversation}
          onlineIds={onlineIds}
        />
      )}
    </aside>
  );
}
