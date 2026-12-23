import { useRef, useState } from "react";
import { ArrowBigDown, ArrowBigUp } from "lucide-react";
import { groupsApi } from "../../../api/groups.js";
import { postApi } from "../../../api/posts.js";
import "./VoteRail.css";

const voteValue = (direction) => {
  if (direction === "upvote") return 1;
  if (direction === "downvote") return -1;
  return 0;
};

const getResponseData = (response) => response?.data ?? response;

export default function VoteRail({
  post,
  account,
  token,
  onNeedAuth,
  onChange,
}) {
  const [myVote, setMyVote] = useState(post.myVote ?? null);
  const count = Number(post.voteCount ?? 0);
  const [voteCount, setVoteCount] = useState(count);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const groupSlug = post.group?.slug || post.groupSlug || "";

  const toggleVote = async (direction) => {
    if (!account) {
      onNeedAuth?.();
      return;
    }
    if (busyRef.current) return;

    const previousVote = myVote;
    const previousCount = voteCount;
    const nextVote = previousVote === direction ? null : direction;
    setMyVote(nextVote);
    setVoteCount(
      previousCount + voteValue(nextVote) - voteValue(previousVote)
    );
    setBusy(true);
    busyRef.current = true;

    try {
      const response = groupSlug
        ? await groupsApi.votePost(groupSlug, post.id, direction, token)
        : await postApi.votePost(post.id, direction, token);
      const data = getResponseData(response);
      const nextServerVote = data?.myVote ?? null;
      const nextServerCount = Number(data?.voteCount ?? 0);
      setMyVote(nextServerVote);
      setVoteCount(nextServerCount);
      onChange?.(nextServerVote, nextServerCount);
    } catch (error) {
      setMyVote(previousVote);
      setVoteCount(previousCount);
      window.alert(error?.message || "Could not update your vote.");
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  };

  return (
    <div className="vote-rail" aria-label="Votes">
      <button
        type="button"
        className={`vote-btn vote-up ${
          myVote === "upvote" ? "is-upvoted" : ""
        }`}
        onClick={(event) => {
          event.stopPropagation();
          toggleVote("upvote");
        }}
        disabled={busy}
        aria-pressed={myVote === "upvote"}
        aria-label={myVote === "upvote" ? "Remove upvote" : "Upvote"}
        title={myVote === "upvote" ? "Remove your upvote" : "Upvote this post"}
      >
        <ArrowBigUp />
      </button>

      <span className="vote-count" aria-label={`Vote score ${voteCount}`}>
        {voteCount}
      </span>

      <button
        type="button"
        className={`vote-btn vote-down ${
          myVote === "downvote" ? "is-downvoted" : ""
        }`}
        onClick={(event) => {
          event.stopPropagation();
          toggleVote("downvote");
        }}
        disabled={busy}
        aria-pressed={myVote === "downvote"}
        aria-label={myVote === "downvote" ? "Remove downvote" : "Downvote"}
        title={
          myVote === "downvote" ? "Remove your downvote" : "Downvote this post"
        }
      >
        <ArrowBigDown />
      </button>
    </div>
  );
}