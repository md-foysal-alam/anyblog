import { Bookmark, BookmarkCheck, Check, Flag, Link2, MessageCircleMore, Share2 } from "lucide-react";
import VoteRail from "../../Feed/components/VoteRail.jsx";
import ReactButton from "../../Feed/components/ReactButton.jsx";

export default function PostActionRail({
  post, account, token, needAuth, handleVoteChange, handleReactionChange,
  totalComments, scrollToComments, saved, toggleSaved, copied, copyLink, tweetUrl,
  isGroupPost = false, onReport,
}) {
  return (
    <div className="post-rail" role="toolbar" aria-label="Post actions">
      <VoteRail key={`${post.id}:${token ?? "anon"}:vote`} post={post} account={account}
        token={token} onNeedAuth={needAuth} onChange={handleVoteChange} />
      <ReactButton key={`${post.id}:${token ?? "anon"}:reaction`} post={post} account={account}
        token={token} onNeedAuth={needAuth} onChange={handleReactionChange} />

      <button type="button" className="rail-btn" onClick={scrollToComments}
        aria-label={`${totalComments} comments`} title="Jump to comments">
        <MessageCircleMore /><span>{totalComments}</span>
      </button>

      {!isGroupPost && (
        <button type="button" className={`rail-btn ${saved ? "active" : ""}`}
          onClick={toggleSaved} aria-pressed={saved}
          aria-label={saved ? "Remove from reading list" : "Add to reading list"}
          title="Reading list">
          {saved ? <BookmarkCheck /> : <Bookmark />}
          <span>{saved ? "Saved" : "Save"}</span>
        </button>
      )}

      <button type="button" className={`rail-btn ${copied ? "active" : ""}`}
        onClick={copyLink} aria-label="Copy link" title="Copy link">
        {copied ? <Check /> : <Link2 />}
        <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      </button>

      {onReport && (
        <button type="button" className="rail-btn" onClick={onReport}
          aria-label="Report post" title="Report post">
          <Flag /><span>Report</span>
        </button>
      )}

      <a className="rail-btn" href={tweetUrl} target="_blank" rel="noopener noreferrer"
        aria-label="Share on X" title="Share on X">
        <Share2 /><span>Share</span>
      </a>
    </div>
  );
}