import { useEffect, useRef, useState } from "react";
import { EMOJI_CATEGORIES, REACTION_EMOJIS } from "../constants.js";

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
      {emojis.map((emoji, index) => (
        <button
          key={`${emoji}-${index}`}
          type="button"
          role="menuitem"
          className="discuss-emoji-btn"
          onClick={() => onPick(emoji)}
          aria-label={emoji}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

export function ComposerEmojiPicker({ onPick }) {
  const [activeCategoryId, setActiveCategoryId] = useState(
    EMOJI_CATEGORIES[0].id
  );
  const gridRef = useRef(null);
  const activeCategory =
    EMOJI_CATEGORIES.find((category) => category.id === activeCategoryId) ||
    EMOJI_CATEGORIES[0];

  // Start each category from the top so the grid never appears shifted.
  useEffect(() => {
    if (gridRef.current) gridRef.current.scrollTop = 0;
  }, [activeCategoryId]);

  return (
    <div
      className="discuss-emoji-picker discuss-emoji-picker-composer"
      role="dialog"
      aria-label="Insert emoji"
      onMouseDown={(event) => event.preventDefault()}
    >
      <div
        className="discuss-emoji-cats"
        role="tablist"
        aria-label="Emoji categories"
      >
        {EMOJI_CATEGORIES.map((category) => {
          const active = category.id === activeCategory.id;
          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={category.label}
              title={category.label}
              className={`discuss-emoji-cat${active ? " active" : ""}`}
              onClick={() => setActiveCategoryId(category.id)}
            >
              {category.icon}
            </button>
          );
        })}
      </div>

      <div
        ref={gridRef}
        className="discuss-emoji-grid"
        role="tabpanel"
        aria-label={activeCategory.label}
      >
        {activeCategory.emojis.map((emoji, index) => (
          <button
            key={`${activeCategory.id}-${emoji}-${index}`}
            type="button"
            role="menuitem"
            className="discuss-emoji-btn"
            onClick={() => onPick(emoji)}
            aria-label={emoji}
            title={emoji}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
