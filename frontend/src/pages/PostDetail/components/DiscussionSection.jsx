import { Link } from "react-router-dom";
import CommentItem from "./CommentItem.jsx";
import CommentComposer from "./CommentComposer.jsx";
import PageLoader from "../../../Components/PageLoader.jsx";
import { COMMENT_SORTS } from "../constants.js";

export default function DiscussionSection({
  totalComments, topLevelTotal, commentsHasMore, commentSort, setCommentSort,
  account, accountProfileUrl, newComment, setNewComment, handleAddComment,
  commentComposerRevision, submitting, commentsLoading, sortedComments,
  internalPostId, postAuthorUsername, replyingTo, setReplyingTo, submitReply,
  token, needAuth, handleCommentReactionChange, deletingCommentId,
  handleDeleteComment, handleEditComment, loadReplies, newCommentId,
  newCommentRef, loadMoreComments, commentsLoadingMore, returnToPost,
  canComment = true, groupSlug = "", onReact, onReportComment,
}) {
  return (
    <section className="discussion" id="comments">
      <div className="discussion-head">
        <h3>Discussion</h3>
        <span className="discussion-count">{totalComments}</span>
        {(topLevelTotal > 1 || commentsHasMore) && (
          <div className="comment-sort" role="group" aria-label="Sort comments">
            {COMMENT_SORTS.map((item) => (
              <button key={item.value} type="button"
                className={commentSort === item.value ? "active" : ""}
                onClick={() => setCommentSort(item.value)}
                aria-pressed={commentSort === item.value}>
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {account ? (
        canComment ? (
          <CommentComposer
            account={account}
            accountProfileUrl={accountProfileUrl}
            newComment={newComment}
            onChange={(event) => setNewComment(event.target.value)}
            onSubmit={handleAddComment}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                handleAddComment(event);
              }
            }}
            submitting={submitting}
            commentsLoading={commentsLoading}
            revision={commentComposerRevision}
          />
        ) : (
          <div className="signin-prompt">
            <p>
              Join this group to comment on posts and reply to people.
              {groupSlug && (
                <>
                  {" "}
                  <Link to={`/groups/${encodeURIComponent(groupSlug)}`}>
                    Visit the group
                  </Link>
                  .
                </>
              )}
            </p>
          </div>
        )
      ) : (
        <div className="signin-prompt">
          <p>
            <Link to="/signin" state={{ from: returnToPost }}>Sign in</Link>{" "}
            to join the discussion, or{" "}
            <Link to="/signup" state={{ from: returnToPost }}>create an account</Link>.
          </p>
        </div>
      )}

      {commentsLoading ? (
        <PageLoader label="Loading comments…" />
      ) : sortedComments.length === 0 ? (
        <p className="muted">No comments yet. Start the conversation!</p>
      ) : (
        <div className="comment-list">
          {sortedComments.map((comment) => (
            <CommentItem key={comment.id} postId={internalPostId}
              comment={comment} postAuthorUsername={postAuthorUsername}
              replyingTo={replyingTo} setReplyingTo={setReplyingTo}
              submitReply={submitReply} account={account} token={token}
              onNeedAuth={needAuth} onCommentReactionChange={handleCommentReactionChange}
              deletingCommentId={deletingCommentId} onDeleteComment={handleDeleteComment}
              onEditComment={handleEditComment} onLoadReplies={loadReplies}
              isSubmitting={submitting} isNew={comment.id === newCommentId}
              registerRef={newCommentRef} onReact={onReact}
              onReportComment={onReportComment} />
          ))}
          {commentsHasMore && (
            <button type="button" className="load-more-comments"
              onClick={loadMoreComments} disabled={commentsLoadingMore}>
              {commentsLoadingMore ? "Loading more comments…" : "Load more comments"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}