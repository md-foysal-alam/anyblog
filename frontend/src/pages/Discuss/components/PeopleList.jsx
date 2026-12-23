import { memo } from "react";
import { Search, Users } from "lucide-react";
import { PEOPLE_FILTERS } from "../constants.js";
import ContactRow from "./ContactRow.jsx";
import EmptyState from "./EmptyState.jsx";
import ListSkeleton from "./ListSkeleton.jsx";

function PeopleList({
  contacts,
  visibleContacts,
  loading,
  filter,
  onFilterChange,
  searchQuery,
  sidebarSearch,
  onStartConversation,
  onlineIds,
}) {
  const hasContacts = contacts.length > 0;

  return (
    <div className="discuss-list" role="tabpanel" aria-label="People">
      <div
        className="discuss-people-filter"
        role="group"
        aria-label="Filter people"
      >
        {PEOPLE_FILTERS.map((item) => {
          const active = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              className={`discuss-filter-chip${active ? " active" : ""}`}
              aria-pressed={active}
              onClick={() => onFilterChange(item.value)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {loading && !hasContacts && <ListSkeleton />}

      {!loading && hasContacts && visibleContacts.length === 0 && (
        <EmptyState
          icon={Search}
          title={searchQuery ? "No people found" : "Nobody in this group"}
        >
          {searchQuery
            ? `Nobody matches “${sidebarSearch.trim()}”.`
            : "Follow people or gain followers to start chatting with them."}
        </EmptyState>
      )}

      {!loading && !hasContacts && (
        <EmptyState icon={Users} title="No followers or following yet">
          Follow people or gain followers to start chatting with them.
        </EmptyState>
      )}

      {visibleContacts.map((contact) => (
        <ContactRow
          key={contact.id}
          contact={contact}
          isOnline={Boolean(onlineIds?.has(contact.id))}
          onStart={onStartConversation}
        />
      ))}
    </div>
  );
}

export default memo(PeopleList);
