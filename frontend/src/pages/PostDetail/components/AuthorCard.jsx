import { Link } from "react-router-dom";
import FollowButton from "../../../Components/FollowButton.jsx";

const avatarUrl = (user) =>
  user?.avatarUrl ||
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    user?.displayName || user?.username || "user"
  )}&background=af6a51&color=fff`;

export default function AuthorCard({
  authorLabel, authorProfileUrl, post, account, token, needAuth, followers,
}) {
  return (
    <div className="author-card">
      <div className="author-card-body">
        <div className="author-card-top">
          {authorProfileUrl ? (
            <Link to={authorProfileUrl} className="author-card-avatar-link"
              aria-label={`Visit ${authorLabel}'s profile`}>
              <img src={avatarUrl(post.author)} alt="" className="author-card-avatar" />
            </Link>
          ) : (
            <img src={avatarUrl(post.author)} alt="" className="author-card-avatar" />
          )}
          <h2 className="author-card-name">
            {authorProfileUrl ? (
              <Link to={authorProfileUrl} className="author-card-name-link">{authorLabel}</Link>
            ) : authorLabel}
          </h2>
          {post.author?.username && (
            <span className="author-card-follow">
              <FollowButton userId={post.author.id} username={post.author.username}
                account={account} token={token} onNeedAuth={needAuth}
                initialIsFollowing={post.author?.relationship?.isFollowing ?? post.author?.isFollowing}
                initialFollowersCount={followers} />
            </span>
          )}
        </div>
        {post.author?.bio && <p className="author-card-bio">{post.author.bio}</p>}
        {followers != null && (
          <p className="author-card-stats">
            <strong>{followers}</strong> {Number(followers) === 1 ? "follower" : "followers"}
          </p>
        )}
        {authorProfileUrl && (
          <Link to={authorProfileUrl} className="btn btn-ghost btn-sm">View profile</Link>
        )}
      </div>
    </div>
  );
}