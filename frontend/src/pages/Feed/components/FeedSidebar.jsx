import { Link } from "react-router-dom";
import { buildProfilePath } from "../../../api/postUrl.js";
import {
  Bookmark,
  Bell,
  CheckCheck,
  EyeOff,
  Flame,
  Hash,
  PenLine,
  UserRound,
  Users,
} from "lucide-react";

function FeedButton({ active, onClick, Icon, label, count }) {
  return (
    <button
      type="button"
      className={`side-feed-btn ${active ? "active" : ""}`}
      onClick={onClick}
    >
      <Icon />
      {label}
      <em>{count}</em>
    </button>
  );
}

function TagList({ title, tags, activeTag, onTagChange }) {
  return (
    <div className="side-tags">
      <h3>{title}</h3>

      {tags.map(({ tag, count }) => (
        <button
          key={tag}
          type="button"
          className={`side-tag ${activeTag === tag ? "active" : ""}`}
          onClick={() => onTagChange(activeTag === tag ? "" : tag)}
        >
          #{tag}
          {count != null && <em>{count}</em>}
        </button>
      ))}
    </div>
  );
}

export default function FeedSidebar({
  account,
  streak,
  filter,
  onFilterChange,
  savedCount,
  followingCount,
  followedTags,
  readCount,
  hiddenCount,
  popularTags,
  activeTag,
  onTagChange,
}) {
  const toggle = (value) =>
    onFilterChange(filter === value ? "all" : value);

  return (
    <aside className="feed-sidebar">
      {!account && (
        <div className="side-cta">
          <h3>Welcome to anyBlog</h3>

          <p className="muted">
            Join a community of writers and readers.
          </p>

          <Link to="/signup" className="btn btn-primary block">
            Create account
          </Link>

          <Link
            to="/signin"
            className="btn btn-ghost block"
            style={{ marginTop: 8 }}
          >
            Sign in
          </Link>
        </div>
      )}

      {streak.count > 0 && (
        <div className="streak-card">
          <div className="streak-icon">
            <Flame />
          </div>

          <div>
            <div className="streak-count">
              {streak.count} day{streak.count === 1 ? "" : "s"} streak
            </div>

            <div className="muted">
              Best: {streak.best || streak.count} days
            </div>
          </div>
        </div>
      )}

      <div className="side-feeds">
        <h3>Your feeds</h3>

        <FeedButton
          active={filter === "saved"}
          onClick={() => toggle("saved")}
          Icon={Bookmark}
          label="Reading list"
          count={savedCount}
        />

        {account && (
          <FeedButton
            active={filter === "following"}
            onClick={() => toggle("following")}
            Icon={Users}
            label="Following posts"
            count={followingCount}
          />
        )}

        {followedTags.length > 0 && (
          <FeedButton
            active={filter === "mytags"}
            onClick={() => toggle("mytags")}
            Icon={Hash}
            label="My tags"
            count={followedTags.length}
          />
        )}

        {readCount > 0 && (
          <FeedButton
            active={filter === "read"}
            onClick={() => toggle("read")}
            Icon={CheckCheck}
            label="Marked read"
            count={readCount}
          />
        )}

        {hiddenCount > 0 && (
          <FeedButton
            active={filter === "hidden"}
            onClick={() => toggle("hidden")}
            Icon={EyeOff}
            label="Hidden"
            count={hiddenCount}
          />
        )}
      </div>

      {account && (
        <div className="side-feeds side-space">
          <h3>Your space</h3>

          <Link
            to={buildProfilePath(account.username) || "/dashboard"}
            className="side-feed-btn"
          >
            <UserRound />
            My profile &amp; posts
          </Link>

          <Link to="/notifications" className="side-feed-btn">
            <Bell />
            Notifications
          </Link>

          <Link to="/write" className="side-feed-btn">
            <PenLine />
            Write a story
          </Link>
        </div>
      )}

      {followedTags.length > 0 && (
        <TagList
          title="My tags"
          tags={followedTags.map((tag) => ({ tag }))}
          activeTag={activeTag}
          onTagChange={onTagChange}
        />
      )}

      {popularTags.length > 0 && (
        <TagList
          title="Popular tags"
          tags={popularTags
            .slice(0, 10)
            .map(([tag, count]) => ({ tag, count }))}
          activeTag={activeTag}
          onTagChange={onTagChange}
        />
      )}
    </aside>
  );
}