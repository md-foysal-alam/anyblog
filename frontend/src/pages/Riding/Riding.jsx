import { Link } from "react-router-dom";
import { Bike } from "lucide-react";
import Header from "../../Components/Header.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";

export default function Riding() {
  usePageMeta({
    title: "Riding is coming soon",
    description: "The riding section of anyBlog is coming soon.",
    path: "/riding",
    noindex: true,
  });

  return (
    <>
      <Header />
      <main className="app-guard-error center">
        <div className="card center-text app-coming-soon-card">
          <span className="app-coming-soon-icon">
            <Bike size={30} aria-hidden="true" />
          </span>
          <p className="app-coming-soon-label">COMING SOON</p>
          <h1>Riding is on the way</h1>
          <p className="muted">
            The riding section is coming soon. Check back later!
          </p>
          <Link to="/" className="btn btn-ghost">
            Back to feed
          </Link>
        </div>
      </main>
    </>
  );
}
