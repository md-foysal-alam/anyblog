import { hasReacted } from "../utils.js";

export default function MessageReactions({ reactions, accountId, onToggle }) {
  if (!reactions?.length) return null;
  return (
    <div className="discuss-reactions">
      {reactions.map((reaction) => {
        const mineReacted = hasReacted(reaction, accountId);
        return (
          <button
            key={reaction.emoji}
            type="button"
            className={`discuss-reaction-chip${mineReacted ? " mine" : ""}`}
            onClick={() => onToggle(reaction.emoji)}
            title={
              mineReacted
                ? "Remove your reaction"
                : "React with this emoji"
            }
            aria-pressed={mineReacted}
          >
            <span aria-hidden="true">{reaction.emoji}</span>
            {reaction.count > 1 && (
              <span className="discuss-reaction-count">{reaction.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
