import { useId, useRef, useState } from "react";

import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import "./MarkdownCommentEditor.css";

export default function MarkdownCommentEditor({
  value,
  onChange,
  placeholder,
  ariaLabel,
  rows = 3,
  maxLength = 5000,
  disabled = false,
  autoFocus = false,
  compact = false,
  onKeyDown,
}) {
  const [mode, setMode] = useState("write");
  const textareaRef = useRef(null);
  const previewRef = useRef(null);
  const writeTabRef = useRef(null);
  const previewTabRef = useRef(null);
  const id = useId();
  const writeTabId = `${id}-write-tab`;
  const previewTabId = `${id}-preview-tab`;
  const panelId = `${id}-panel`;
  const isPreview = mode === "preview";
  const hasContent = Boolean(String(value ?? "").trim());

  const focusMode = (nextMode) => {
    if (nextMode === "write") textareaRef.current?.focus();
    else previewRef.current?.focus();
  };

  const selectMode = (nextMode, focusPanel = true) => {
    setMode(nextMode);
    if (focusPanel) {
      window.requestAnimationFrame(() => focusMode(nextMode));
    }
  };

  const handleTabKeyDown = (event) => {
    let nextMode = null;

    if (event.key === "ArrowLeft" || event.key === "Home") {
      nextMode = "write";
    } else if (event.key === "ArrowRight" || event.key === "End") {
      nextMode = "preview";
    }

    if (!nextMode) return;
    event.preventDefault();
    selectMode(nextMode, false);
    (nextMode === "write" ? writeTabRef : previewTabRef).current?.focus();
  };

  return (
    <div
      className={`markdown-comment-editor ${compact ? "is-compact" : ""} ${isPreview ? "is-preview" : ""}`.trim()}
      onKeyDown={onKeyDown}
    >
      <div
        className="markdown-comment-tabs"
        role="tablist"
        aria-label="Comment editor mode"
        onKeyDown={handleTabKeyDown}
      >
        <button
          ref={writeTabRef}
          type="button"
          role="tab"
          id={writeTabId}
          aria-selected={!isPreview}
          aria-controls={panelId}
          tabIndex={isPreview ? -1 : 0}
          className={`markdown-comment-tab ${!isPreview ? "is-active" : ""}`.trim()}
          onClick={() => selectMode("write")}
          disabled={disabled}
        >
          Write
        </button>
        <button
          ref={previewTabRef}
          type="button"
          role="tab"
          id={previewTabId}
          aria-selected={isPreview}
          aria-controls={panelId}
          tabIndex={isPreview ? 0 : -1}
          className={`markdown-comment-tab ${isPreview ? "is-active" : ""}`.trim()}
          onClick={() => selectMode("preview")}
          disabled={disabled}
        >
          Preview
        </button>
      </div>

      <div
        ref={isPreview ? previewRef : undefined}
        id={panelId}
        role="tabpanel"
        aria-labelledby={isPreview ? previewTabId : writeTabId}
        tabIndex={isPreview ? 0 : undefined}
        className={isPreview ? "markdown-comment-preview" : "markdown-comment-write"}
      >
        {isPreview ? (
          hasContent ? (
            <MarkdownContent
              content={value}
              className="comment-markdown"
            />
          ) : (
            <p className="markdown-comment-empty">
              Nothing to preview yet. Switch to Write and add some Markdown.
            </p>
          )
        ) : (
          <textarea
            ref={textareaRef}
            aria-label={ariaLabel}
            autoFocus={autoFocus}
            rows={rows}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            maxLength={maxLength}
            disabled={disabled}
          />
        )}
      </div>
    </div>
  );
}
