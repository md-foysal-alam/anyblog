import { useMemo, useState } from "react";
import { Forward, X } from "lucide-react";
import { discussApi } from "../../../api/discuss.js";
import { displayNameOf } from "../utils.js";
import Avatar from "./Avatar.jsx";
import ModalShell from "./ModalShell.jsx";
import SidebarSearch from "./SidebarSearch.jsx";

function previewTextOf(message) {
  const content = message?.content?.trim();
  if (content) return content;
  if (message?.mediaType === "video") return "Video";
  if (message?.mediaType === "audio") return "Voice message";
  if (message?.mediaUrl) return "Photo";
  return "";
}

export default function ForwardModal({
  message,
  conversations = [],
  contacts = [],
  token,
  onClose,
  onForwarded,
}) {
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const query = search.trim().toLowerCase();

  const visibleConversations = useMemo(() => {
    if (!query) return conversations;
    return conversations.filter((conversation) => {
      const isGroup = conversation.type === "group";
      const haystack = isGroup
        ? `${conversation.name || "Group"}`
        : `${displayNameOf(conversation.otherUser)} ${
            conversation.otherUser?.username || ""
          }`;
      return haystack.toLowerCase().includes(query);
    });
  }, [conversations, query]);

  // Contacts that don't already have a chat can start a fresh conversation
  // when forwarding, so every follower/following is reachable.
  const visibleContacts = useMemo(() => {
    const withChat = new Set(
      conversations
        .filter((conversation) => conversation.type !== "group")
        .map((conversation) => conversation.otherUser?.id)
        .filter(Boolean)
    );
    let list = (contacts || []).filter((contact) => !withChat.has(contact.id));
    if (query) {
      list = list.filter((contact) =>
        `${displayNameOf(contact)} ${contact.username || ""}`
          .toLowerCase()
          .includes(query)
      );
    }
    return list;
  }, [contacts, conversations, query]);

  const sendToConversation = async (conversationId) => {
    const data = await discussApi.sendMessage(
      conversationId,
      message?.content ?? "",
      token,
      {
        mediaUrl: message?.mediaUrl ?? null,
        mediaType: message?.mediaType ?? null,
      }
    );
    return { conversationId, sentMessage: data?.message ?? null };
  };

  const handleForwardToConversation = async (conversation) => {
    if (busyId || !token) return;
    setBusyId(conversation.id);
    setError("");
    try {
      const result = await sendToConversation(conversation.id);
      onForwarded?.(result.conversationId, result.sentMessage);
    } catch (err) {
      setError(err?.message || "Couldn't forward the message.");
    } finally {
      setBusyId(null);
    }
  };

  const handleForwardToContact = async (contact) => {
    if (busyId || !token) return;
    setBusyId(contact.id);
    setError("");
    try {
      let conversationId = contact.conversationId;
      if (!conversationId) {
        const data = await discussApi.createConversation(contact.id, token);
        conversationId = data?.conversation?.id;
      }
      if (!conversationId) {
        throw new Error("Couldn't start a chat with this person.");
      }
      const result = await sendToConversation(conversationId);
      onForwarded?.(result.conversationId, result.sentMessage);
    } catch (err) {
      setError(err?.message || "Couldn't forward the message.");
    } finally {
      setBusyId(null);
    }
  };

  const preview = previewTextOf(message);
  const hasResults =
    visibleConversations.length > 0 || visibleContacts.length > 0;

  return (
    <ModalShell
      label="Forward message"
      className="discuss-forward-modal"
      onClose={onClose}
    >
      <header className="discuss-modal-head">
        <h2>Forward message</h2>
        <button
          type="button"
          className="discuss-modal-close"
          onClick={onClose}
          aria-label="Close forward dialog"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      {preview && (
        <div className="discuss-forward-preview">
          <Forward size={14} aria-hidden="true" />
          <span>{preview}</span>
        </div>
      )}

      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}

      <SidebarSearch
        value={search}
        onChange={setSearch}
        placeholder="Search chats and people"
        ariaLabel="Search chats to forward to"
      />

      <div className="discuss-forward-list">
        {visibleConversations.length > 0 && (
          <>
            <p className="discuss-forward-section">Chats</p>
            {visibleConversations.map((conversation) => {
              const isGroup = conversation.type === "group";
              const name = isGroup
                ? conversation.name || "Group"
                : displayNameOf(conversation.otherUser);
              return (
                <button
                  key={conversation.id}
                  type="button"
                  className="discuss-forward-row"
                  onClick={() => handleForwardToConversation(conversation)}
                  disabled={Boolean(busyId)}
                >
                  <Avatar
                    user={conversation.otherUser}
                    name={conversation.name}
                    iconUrl={conversation.iconUrl}
                    isGroup={isGroup}
                  />
                  <span className="discuss-forward-row-body">
                    <strong>{name}</strong>
                    <span className="muted">
                      {isGroup
                        ? `${conversation.memberCount ?? 0} members`
                        : `@${conversation.otherUser?.username ?? ""}`}
                    </span>
                  </span>
                  {busyId === conversation.id && (
                    <span className="discuss-forward-row-busy">Sending…</span>
                  )}
                </button>
              );
            })}
          </>
        )}

        {visibleContacts.length > 0 && (
          <>
            <p className="discuss-forward-section">People</p>
            {visibleContacts.map((contact) => (
              <button
                key={contact.id}
                type="button"
                className="discuss-forward-row"
                onClick={() => handleForwardToContact(contact)}
                disabled={Boolean(busyId)}
              >
                <Avatar user={contact} />
                <span className="discuss-forward-row-body">
                  <strong>{displayNameOf(contact)}</strong>
                  <span className="muted">@{contact.username}</span>
                </span>
                {busyId === contact.id && (
                  <span className="discuss-forward-row-busy">Sending…</span>
                )}
              </button>
            ))}
          </>
        )}

        {!hasResults && (
          <p className="muted discuss-new-group-empty">
            No chats or people match your search.
          </p>
        )}
      </div>

      <footer className="discuss-modal-footer">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onClose}
          disabled={Boolean(busyId)}
        >
          Cancel
        </button>
      </footer>
    </ModalShell>
  );
}
