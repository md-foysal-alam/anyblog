import { useId, useState } from "react";
import { X } from "lucide-react";
import { MAX_TAGS, MAX_TAG_LENGTH, normalizeTag } from "../api/tags.js";
import "./TagInput.css";

export default function TagInput({
  id,
  tags,
  onChange,
  disabled = false,
  placeholder = "Add tags, e.g. travel, design…"
}) {
  const fallbackId = useId();
  const inputId = id || fallbackId;
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState("");
  const isFull = tags.length >= MAX_TAGS;

  const addTags = (rawValues) => {
    const next = [...tags];
    let nextNotice = "";

    for (const raw of rawValues) {
      if (!String(raw).trim()) continue;

      const tag = normalizeTag(raw);
      if (!tag) continue;

      if (tag.length > MAX_TAG_LENGTH) {
        nextNotice = `Each tag can be at most ${MAX_TAG_LENGTH} characters.`;
        continue;
      }
      if (next.includes(tag)) continue;
      if (next.length >= MAX_TAGS) {
        nextNotice = `You can add up to ${MAX_TAGS} tags per post.`;
        break;
      }
      next.push(tag);
    }

    if (next.length !== tags.length) onChange(next);
    setNotice(nextNotice);
  };

  const commit = (raw = input) => {
    const parts = String(raw)
      .split(/[,\n]+/)
      .map((part) => part.trim())
      .filter(Boolean);

    if (parts.length > 0) addTags(parts);
    setInput("");
  };

  const handleChange = (event) => {
    const value = event.target.value;
    if (notice) setNotice("");

    if (/[,\n]/.test(value)) {
      const parts = value.split(/[,\n]+/);
      const trailing = parts.pop() ?? "";
      addTags(
        parts
          .map((part) => part.trim())
          .filter(Boolean)
      );
      setInput(trailing);
      return;
    }

    setInput(value);
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
      return;
    }

    if (event.key === "Backspace" && input === "" && tags.length > 0) {
      onChange(tags.slice(0, -1));
      setNotice("");
    }
  };

  return (
    <div className={`tag-input ${disabled ? "is-disabled" : ""}`}>
      <div className={`tag-input-box ${isFull ? "is-full" : ""}`}>
        {tags.map((tag) => (
          <span className="tag-input-chip" key={tag}>
            #{tag}
            <button
              type="button"
              className="tag-input-remove"
              onClick={() => onChange(tags.filter((item) => item !== tag))}
              disabled={disabled}
              aria-label={`Remove tag ${tag}`}
            >
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          id={inputId}
          className="tag-input-field"
          value={input}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (input.trim()) commit();
          }}
          placeholder={
            isFull
              ? "Tag limit reached"
              : tags.length === 0
                ? placeholder
                : "Add another tag…"
          }
          maxLength={MAX_TAG_LENGTH + 1}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled || isFull}
          aria-label="Add a tag"
        />
      </div>
      <div className="tag-input-meta">
        <span className="tag-input-hint">
          Press Enter or comma to add. Tags are lowercase.
        </span>
        <span className="tag-input-count" aria-live="polite">
          {tags.length}/{MAX_TAGS}
        </span>
      </div>
      {notice && (
        <p className="tag-input-notice" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
