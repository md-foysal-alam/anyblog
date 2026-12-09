import { Link } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import { getPostUrl } from "../../../api/postUrl.js";
import { formatDate } from "./helpers.js";

// Optional fields: each is only rendered if the API sends it.
const getExcerpt = (p) => p.excerpt || p.subtitle || p.summary || p.description || "";
const getThumb = (p) =>
  p.coverImageUrl || p.coverImage || p.thumbnailUrl || p.thumbnail || p.imageUrl || "";
const getTag = (p) => {
  if (!Array.isArray(p.tags) || p.tags.length === 0) return "";
  const t = p.tags[0];
  return typeof t === "string" ? t : t?.name || "";
};
const getReadTime = (p) => {
  const n = Number(p.readingTime ?? p.readTime ?? p.readingTimeMinutes);
  return Number.isFinite(n) && n > 0 ? `${Math.ceil(n)} min read` : "";
};

export default function PostRow({ post, username, isOwner, onEdit, onDelete }) {
  const postUrl = getPostUrl(post, username);
  const isDraft = post.status !== "published";
  const title = post.title || "Untitled post";
  const excerpt = getExcerpt(post);
  const thumb = getThumb(post);
  const tag = getTag(post);
  const readTime = getReadTime(post);

  return (
    <article className="dash-post-row">
      <div className="dash-post-main">
        <Link to={postUrl} className="dash-post-title">
          {title}
        </Link>

        {excerpt && <p className="dash-post-excerpt">{excerpt}</p>}

        <div className="dash-post-foot">
          <div className="dash-post-meta">
            {isDraft && <span className="dash-post-draft">Draft</span>}
            {post.createdAt && <span>{formatDate(post.createdAt)}</span>}
            {readTime && <span>{readTime}</span>}
            {tag && <span className="dash-post-topic">{tag}</span>}
          </div>

          {isOwner && (
            <div className="dash-post-actions">
              <button
                type="button"
                className="dash-icon-btn"
                onClick={() => onEdit(post.id)}
                aria-label={`Edit ${title}`}
                title="Edit"
              >
                <Pencil size={17} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="dash-icon-btn danger"
                onClick={() => onDelete(post)}
                aria-label={`Delete ${title}`}
                title="Delete"
              >
                <Trash2 size={17} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {thumb && (
        <Link to={postUrl} className="dash-post-thumb" tabIndex={-1} aria-hidden="true">
          <img src={thumb} alt="" loading="lazy" />
        </Link>
      )}
    </article>
  );
}