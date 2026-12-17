import { lazy, Suspense } from "react";

import "./MarkdownContent.css";

const MarkdownRenderer = lazy(() => import("./MarkdownRenderer.jsx"));

export default function MarkdownContent({
  content,
  className = "",
  searchQuery = "",
  onClick,
  breaks = true,
}) {
  return (
    <Suspense
      fallback={
        <div className="markdown-content-loading" role="status">
          Rendering Markdown…
        </div>
      }
    >
      <MarkdownRenderer
        content={content}
        className={className}
        searchQuery={searchQuery}
        onClick={onClick}
        breaks={breaks}
      />
    </Suspense>
  );
}
