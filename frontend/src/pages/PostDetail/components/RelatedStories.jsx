import { Link } from "react-router-dom";
import SmartLoader from "../../../Components/SmartLoader.jsx";
import { getPostUrl } from "../../../api/postUrl.js";
import { getOptimizedImageUrl, getVideoPosterUrl } from "../../../api/mediaUrl.js";
import { getTags, readingTime } from "../../Feed/utils.js";

const getThumbnail = (post) => {
  const media = Array.isArray(post?.media) ? post.media : [];
  const image = media.find((item) => item?.url && item.type !== "video");
  if (image) return getOptimizedImageUrl(image.url, 160);
  const video = media.find((item) => item?.url && item.type === "video");
  return video ? getVideoPosterUrl(video.url, 320) : "";
};

export default function RelatedStories({
  relatedLoading,
  relatedError,
  relatedPosts,
  retryRelated,
}) {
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
            const url = getPostUrl(relatedPost) ?? "/";
            const authorName =
              relatedPost.author?.displayName || relatedPost.author?.username || "Unknown author";
            const thumbnail = getThumbnail(relatedPost);
            const tags = getTags(relatedPost).slice(0, 2);
            const minutes = readingTime(relatedPost);

            return (
              <li key={relatedPost.id}>
                <Link to={url} className="related-story-link">
                  {thumbnail && (
                    <img
                      src={thumbnail}
                      alt=""
                      className="related-story-thumb"
                      loading="lazy"
                    />
                  )}
                  <span className="related-story-copy">
                    <span className="related-story-title">
                      {relatedPost.title || "Untitled story"}
                    </span>
                    <span className="related-story-meta">
                      <span className="related-story-author">{authorName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{minutes} min read</span>
                    </span>
                    {tags.length > 0 && (
                      <span className="related-story-tags">
                        {tags.map((tag) => (
                          <span key={tag} className="related-story-tag">#{tag}</span>
                        ))}
                      </span>
                    )}
                  </span>
                </Link>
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
