import { useRef, useState } from "react";
import { Heart } from "lucide-react";
import { postApi } from "../../../api/posts.js";
import { groupsApi } from "../../../api/groups.js";

const getResponseData = (response) => response?.data ?? response;

export default function ReactButton({
  post,
  account,
  token,
  onNeedAuth,
  onChange,
  onToggleReaction,
  variant = "default",
  className = "",
}) {
  const [liked, setLiked] = useState(Boolean(post.likedByMe));
  const [count, setCount] = useState(
    Number(post.likeCount ?? post.reactionCount ?? 0)
  );
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const groupSlug = post.group?.slug || post.groupSlug || "";

  const handleClick = async (event) => {
    event.stopPropagation();
    if (!account) {
      onNeedAuth?.();
      return;
    }
    if (busyRef.current) return;

    const previousLiked = liked;
    const previousCount = count;
    setLiked(!previousLiked);
    setCount(Math.max(0, previousCount + (previousLiked ? -1 : 1)));
    setBusy(true);
    busyRef.current = true;

    try {
      let data;
      if (onToggleReaction) {
        data = await onToggleReaction(post);
        data = getResponseData(data);
      } else {
        const response = groupSlug
          ? await groupsApi.toggleReaction(groupSlug, post.id, token)
          : await postApi.reactToPost(post.id, token);
        data = getResponseData(response);
      }
      const serverLiked = Boolean(data?.liked);
      const serverCount = Number(
        data?.likeCount ?? data?.reactionCount ?? 0
      );
      setLiked(serverLiked);
      setCount(serverCount);
      onChange?.(serverLiked, serverCount);
    } catch (error) {
      setLiked(previousLiked);
      setCount(previousCount);
      window.alert(error?.message || "Could not update your reaction.");
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  };

  if (variant === "tweet") {
    const label = liked ? "Unlike this post" : "Like this post";
    return (
      <button
        type="button"
        className={`post-action post-action-react ${
          liked ? "is-liked" : ""
        } ${busy ? "is-busy" : ""} ${className}`}
        onClick={handleClick}
        disabled={busy}
        aria-pressed={liked}
        aria-label={label}
        title={`${label}${count > 0 ? ` · ${count} reactions` : ""}`}
      >
        <Heart fill={liked ? "currentColor" : "none"} />
        <span>{count > 0 ? count : ""}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`post-react-btn ${liked ? "liked" : ""} ${
        busy ? "is-busy" : ""
      } ${className}`}
      onClick={handleClick}
      disabled={busy}
      aria-pressed={liked}
      aria-label={liked ? "Unlike this post" : "Like this post"}
      title={liked ? "You loved this" : "Love this post"}
    >
      <span className="post-react-icon" aria-hidden="true">
        {liked ? "❤️" : "🤍"}
      </span>
      <span className="post-react-count">{count}</span>
    </button>
  );
}
