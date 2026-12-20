import { Link } from "react-router-dom";

export default function PostNotFound({ loadError, backToFeed }) {
  return (
    <div className="center">
      <div className="card center-text">
        <h2>Post not found</h2>
        <p className="muted">
          {loadError || "This story may have been removed or is temporarily unavailable."}
        </p>
        <Link to="/" className="btn btn-primary" onClick={backToFeed}>
          Go back to feed
        </Link>
      </div>
    </div>
  );
}