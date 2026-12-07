import { Link } from "react-router-dom";
import { MessageSquareMore } from "lucide-react";
import Header from "../../Components/Header.jsx";

export default function Discuss() {
  return (
    <>
      <Header />
      <main className="app-guard-error center">
        <div className="card center-text app-coming-soon-card">
          <span className="app-coming-soon-icon">
            <MessageSquareMore size={30} aria-hidden="true" />
          </span>
          <p className="app-coming-soon-label">COMING SOON</p>
          <h1>Discuss is on the way</h1>
          <p className="muted">
            The Discuss section is coming soon. Check back later!
          </p>
          <Link to="/" className="btn btn-ghost">
            Back to feed
          </Link>
        </div>
      </main>
    </>
  );
}
