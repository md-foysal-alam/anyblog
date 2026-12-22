import { Link } from "react-router-dom";
import { MessageSquareMore, Send, Users } from "lucide-react";
import MessengerMicIcon from "./MessengerMicIcon.jsx";

export default function GuestView() {
  return (
    <main className="discuss-guest-page">
      <section className="discuss-guest-card">
        <span className="discuss-guest-icon" aria-hidden="true">
          <MessageSquareMore size={28} />
        </span>
        <p className="discuss-guest-eyebrow">Discuss</p>
        <h1>Discuss with your people</h1>
        <p className="muted discuss-guest-lead">
          Sign in to chat in real time with the people you follow and your
          followers — share photos, voice notes and group conversations.
        </p>

        <ul className="discuss-guest-features">
          <li>
            <Send size={16} aria-hidden="true" />
            <span>Real-time one-to-one and group chat</span>
          </li>
          <li>
            <Users size={16} aria-hidden="true" />
            <span>Group chats with followers &amp; following</span>
          </li>
          <li>
            <MessengerMicIcon size={16} />
            <span>Photos, videos and voice messages</span>
          </li>
        </ul>

        <div className="discuss-guest-actions">
          <Link to="/signin" className="btn btn-primary block">
            Sign in to Discuss
          </Link>
          <Link to="/signup" className="btn btn-ghost block">
            Create an account
          </Link>
        </div>
      </section>
    </main>
  );
}
