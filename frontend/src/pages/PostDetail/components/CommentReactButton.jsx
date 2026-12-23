import { useRef, useState } from "react";
import { Heart } from "lucide-react";
import { postApi } from "../../../api/posts.js";
import { errorMessage } from "../utils/errors.js";

export default function CommentReactButton({ postId, comment, account, token, onNeedAuth, onChange, onReact }) {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const liked = Boolean(comment.likedByMe);
  const count = Math.max(0, Number(comment.likeCount) || 0);

  const handleClick = async (event) => {
    event.stopPropagation();
    if (!account) { onNeedAuth?.(); return; }
    if (busyRef.current || comment._optimistic) return;

    const previousLiked = liked;
    const previousCount = count;
    const nextLiked = !previousLiked;
    const nextCount = Math.max(0, previousCount + (nextLiked ? 1 : -1));

    setBusy(true);
    busyRef.current = true;
    onChange?.(comment.id, nextLiked, nextCount);

    try {
      let data;
      if (onReact) {
        data = await onReact(comment);
      } else {
        const response = await postApi.reactToComment(postId, comment.id, token);
        data = response?.data ?? response;
      }
      onChange?.(comment.id, Boolean(data?.liked), Number(data?.likeCount ?? 0));
    } catch (error) {
      onChange?.(comment.id, previousLiked, previousCount);
      window.alert(errorMessage(error));
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  };

  const label = liked ? "Unlike this comment" : "Like this comment";

  return (
    <button type="button" className={`comment-like-btn ${liked ? "liked" : ""}`}
      onClick={handleClick} disabled={busy || comment._optimistic}
      aria-pressed={liked} aria-label={label}
      title={`${label}${count > 0 ? ` · ${count} likes` : ""}`}>
      <Heart size={14} fill={liked ? "currentColor" : "none"} />
      <span>{liked ? "Liked" : "Like"}</span>
      {count > 0 && <span className="comment-like-count">{count}</span>}
    </button>
  );
}