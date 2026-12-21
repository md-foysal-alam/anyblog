import { MessageSquareMore } from "lucide-react";
import Avatar from "./Avatar.jsx";
import { displayNameOf } from "../utils.js";

export default function ChatEmpty({ contacts = [], onStartConversation }) {
  const suggestions = contacts.slice(0, 6);

  return (
    <div className="discuss-chat-empty">
      <span className="discuss-chat-empty-icon" aria-hidden="true">
        <MessageSquareMore size={30} />
      </span>
      <h2>Your discussions live here</h2>
      <p className="muted">
        Pick a follower, someone you follow, or an existing chat to start
        talking in real time.
      </p>

      {suggestions.length > 0 && (
        <div className="discuss-chat-suggestions">
          <span className="discuss-chat-suggestions-label">
            Start a conversation
          </span>
          <div className="discuss-chat-suggestions-list">
            {suggestions.map((contact) => (
              <button
                key={contact.id}
                type="button"
                className="discuss-suggestion"
                onClick={() => onStartConversation(contact)}
                title={`Message ${displayNameOf(contact)}`}
              >
                <Avatar user={contact} size="sm" />
                <span>{displayNameOf(contact)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
