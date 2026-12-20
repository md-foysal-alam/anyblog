import { Link } from "react-router-dom";
import SmartLoader from "../../../Components/SmartLoader.jsx";
import { buildProfilePath, getPostUrl } from "../../../api/postUrl.js";

export default function RelatedStories({ relatedLoading, relatedError, relatedPosts, retryRelated }) {
  return (
    <section className="related-stories-card" aria-labelledby="related-stories-title">
      <h3 id="related-stories-title">Related stories</h3>
      {relatedLoading ? (
        <SmartLoader variant="related" label="Finding related stories…" />
      ) : relatedError ? (
        <>
          <p className="related-stories-state" role="alert">{relatedError}</p>
          <button type="button" className="related-stories-retry" onClick={retryRelated}>
            Try again
          </button>
        </>
      ) : relatedPosts.length > 0 ? (
        <ol className="related-story-list">
          {relatedPosts.map((relatedPost) => {
            const relatedAuthorUrl = buildProfilePath(relatedPost.author?.username);
            return (
              <li key={relatedPost.id}>
                <Link to={getPostUrl(relatedPost) ?? "/"}>
                  {relatedPost.title || "Untitled story"}
                </Link>
                {relatedAuthorUrl ? (
                  <Link to={relatedAuthorUrl} className="related-story-author">
                    {relatedPost.author.displayName || relatedPost.author.username}
                  </Link>
                ) : (
                  <span>
                    {relatedPost.author?.displayName || relatedPost.author?.username}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="related-stories-state">No other stories to recommend yet.</p>
      )}
    </section>
  );
}