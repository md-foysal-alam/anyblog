import { memo } from "react";
import Avatar from "./Avatar.jsx";
import { displayNameOf } from "../utils.js";

function ContactRow({ contact, isOnline = false, onStart }) {
  return (
    <button
      type="button"
      className="discuss-row discuss-contact-row"
      onClick={() => onStart(contact)}
    >
      <span className="discuss-row-avatar">
        <Avatar user={contact} />
        {isOnline && (
          <span
            className="discuss-online-dot"
            title="Online"
            aria-label="Online"
            role="img"
          />
        )}
      </span>
      <span className="discuss-row-body">
        <span className="discuss-row-top">
          <span className="discuss-row-name">{displayNameOf(contact)}</span>
          <span className="discuss-row-handle">@{contact.username}</span>
        </span>
        <span className="discuss-row-bottom">
          <span className="discuss-row-badges">
            {contact.isFollowing && (
              <span className="discuss-badge following">Following</span>
            )}
            {contact.isFollower && (
              <span className="discuss-badge follower">Follower</span>
            )}
          </span>
          <span className="discuss-row-cta">Chat</span>
        </span>
      </span>
    </button>
  );
}

export default memo(ContactRow);
