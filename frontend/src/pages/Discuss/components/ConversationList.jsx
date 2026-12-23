import { memo, useEffect, useRef } from "react";
import { MessageSquareMore, Search } from "lucide-react";
import ConversationRow from "./ConversationRow.jsx";
import EmptyState from "./EmptyState.jsx";
import ListSkeleton from "./ListSkeleton.jsx";

function ConversationList({
  loading,
  conversations,
  visibleConversations,
  searchQuery,
  sidebarSearch,
  accountId,
  activeId,
  onOpenConversation,
  onFindPeople,
  onlineIds,
}) {
  const hasConversations = conversations.length > 0;
  const listRef = useRef(null);

  // Keep the active conversation visible when it changes from outside a click
  // (deep link, notification, or keyboard navigation).
  useEffect(() => {
    if (!activeId) return;
    const node = listRef.current?.querySelector(
      `[data-conversation-id="${activeId}"]`
    );
    node?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  return (
    <div
      ref={listRef}
      className="discuss-list"
      role="tabpanel"
      aria-label="Conversations"
    >
      {loading && !hasConversations && <ListSkeleton />}

      {!loading && !hasConversations && !searchQuery && (
        <EmptyState
          icon={MessageSquareMore}
          title="No conversations yet"
          action={
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onFindPeople}
            >
              Find people
            </button>
          }
        >
          Open People to message someone you follow or a follower.
        </EmptyState>
      )}

      {!loading && hasConversations && visibleConversations.length === 0 && (
        <EmptyState icon={Search} title="No chats found">
          No conversations match “{sidebarSearch.trim()}”. Try the People tab.
        </EmptyState>
      )}

      {visibleConversations.map((conversation) => (
        <ConversationRow
          key={conversation.id}
          conversation={conversation}
          accountId={accountId}
          isActive={activeId === conversation.id}
          isOnline={Boolean(
            conversation.type !== "group" &&
              conversation.otherUser?.id &&
              onlineIds?.has(conversation.otherUser.id)
          )}
          onOpen={onOpenConversation}
        />
      ))}
    </div>
  );
}

export default memo(ConversationList);
