const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "👏"];

const COMPOSER_EMOJIS = [
  "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🙂",
  "😉", "😊", "😍", "🥰", "😘", "😜", "🤔", "🤗",
  "🤩", "😎", "😢", "😭", "😡", "🥺", "😴", "🤝",
  "👍", "👎", "👏", "🙏", "💪", "🔥", "🎉", "❤️",
  "💔", "✨", "👀", "💯",
];

export default function EmojiPicker({
  emojis = REACTION_EMOJIS,
  onPick,
  className = "",
  label = "Pick an emoji",
}) {
  return (
    <div
      className={`discuss-emoji-picker ${className}`.trim()}
      role="menu"
      aria-label={label}
      onMouseDown={(event) => event.preventDefault()}
    >
      {emojis.map((emoji) => (
        <button
          key={emoji}
          type="button"
          role="menuitem"
          className="discuss-emoji-btn"
          onClick={() => onPick(emoji)}
          aria-label={`React with ${emoji}`}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

export function ComposerEmojiPicker({ onPick }) {
  return (
    <EmojiPicker
      emojis={COMPOSER_EMOJIS}
      onPick={onPick}
      className="discuss-emoji-picker-composer"
      label="Insert emoji"
    />
  );
}
