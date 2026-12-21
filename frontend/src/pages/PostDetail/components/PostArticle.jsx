import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import MediaGallery from "../../../Components/MediaGallery.jsx";
import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import FollowButton from "../../../Components/FollowButton.jsx";
import {
  getPostThemeClass,
  hasCustomPostTheme,
} from "../../../postThemes.js";
import { buildProfilePath } from "../../../api/postUrl.js";
import { formatDate } from "../utils/date.js";

const avatarUrl = (user) =>
  user?.avatarUrl ||
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    user?.displayName || user?.username || "user"
  )}&background=af6a51&color=fff`;

export default function PostArticle({
  post, postImages, postTags, postTaggedUsers, authorLabel, authorProfileUrl,
  account, token, needAuth, followers, readTime, backToFeed,
}) {
  const themeSurfaceClass = hasCustomPostTheme(post.theme)
    ? `post-theme-surface ${getPostThemeClass(post.theme)}`
    : "";

  return (
    <>
      <Link to="/" className="back-link" onClick={backToFeed}>
        <ArrowLeft />Back to feed
      </Link>

      <article className="post-card">
        {postImages.length > 0 && (
          <MediaGallery media={postImages} title={post.title || "Post"}
            label="Post media" variant="reader" priorityFirst />
        )}

        <div className="post-body">
          <div className="post-header-meta">
            {authorProfileUrl ? (
              <Link to={authorProfileUrl} className="post-header-avatar-link"
                aria-label={`Visit ${authorLabel}'s profile`}>
                <img src={avatarUrl(post.author)} alt={post.author?.username || "author"}
                  className="post-header-avatar" />
              </Link>
            ) : (
              <img src={avatarUrl(post.author)} alt={post.author?.username || "author"}
                className="post-header-avatar" />
            )}

            <div className="post-meta-text">
              <div className="post-author-line">
                {authorProfileUrl ? (
                  <Link to={authorProfileUrl} className="author post-author-link">{authorLabel}</Link>
                ) : (
                  <span className="author">{authorLabel}</span>
                )}
                {post.author?.username && (
                  <span className="post-header-follow">
                    <FollowButton userId={post.author.id} username={post.author.username}
                      account={account} token={token} onNeedAuth={needAuth}
                      initialIsFollowing={post.author?.relationship?.isFollowing ?? post.author?.isFollowing}
                      initialFollowersCount={followers} />
                  </span>
                )}
              </div>
              <div className="post-meta-sub">
                <span>{formatDate(post.createdAt)}</span>
                <span className="post-meta-sep">•</span>
                <span>{readTime} min read</span>
              </div>
            </div>
          </div>

          <div className={`post-hero-block ${themeSurfaceClass}`.trim()}>
            <h1 className="post-hero-title">{post.title}</h1>

            <div className="prose">
              <MarkdownContent content={post.content} />
            </div>
          </div>

          {postTags.length > 0 && (
            <div className="post-detail-tags" aria-label="Post tags">
              {postTags.map((tag) => (
                <Link key={tag} to={`/search?tag=${encodeURIComponent(tag)}`} className="post-detail-tag">
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {postTaggedUsers.length > 0 && (
            <div className="post-detail-people" aria-label="Tagged people">
              <span className="post-detail-people-label">With</span>
              {postTaggedUsers.map((person) => {
                const label = person.displayName || person.username;
                const url = buildProfilePath(person.username);
                return url ? (
                  <Link key={person.id || person.username} to={url} className="post-detail-person">
                    <img src={avatarUrl(person)} alt="" className="post-detail-person-avatar" loading="lazy" />
                    {label}
                  </Link>
                ) : (
                  <span key={person.id || person.username} className="post-detail-person">
                    <img src={avatarUrl(person)} alt="" className="post-detail-person-avatar" loading="lazy" />
                    {label}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </article>
    </>
  );
}