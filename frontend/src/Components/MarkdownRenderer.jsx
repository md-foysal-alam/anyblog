import { isValidElement, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";

const remarkBreaks = () => (tree) => {
  const visit = (parent) => {
    if (!Array.isArray(parent.children)) return;
    if (parent.type === "code" || parent.type === "inlineCode") return;

    parent.children = parent.children.flatMap((child) => {
      if (child.type !== "text" || !child.value.includes("\n")) {
        visit(child);
        return [child];
      }

      const parts = [];
      child.value.split("\n").forEach((value, index) => {
        if (index > 0) parts.push({ type: "break" });
        if (value) parts.push({ type: "text", value });
      });
      return parts;
    });
  };

  visit(tree);
};

const createSearchHighlightPlugin = (searchQuery) => () => (tree) => {
  const query = searchQuery.trim().toLowerCase();
  if (!query) return;

  const visit = (parent) => {
    if (!Array.isArray(parent.children)) return;

    parent.children = parent.children.flatMap((child) => {
      if (child.type !== "text" || typeof child.value !== "string") {
        visit(child);
        return [child];
      }

      const text = child.value;
      const normalizedText = text.toLowerCase();
      const highlighted = [];
      let offset = 0;

      while (offset < text.length) {
        const matchIndex = normalizedText.indexOf(query, offset);
        if (matchIndex === -1) {
          highlighted.push({ type: "text", value: text.slice(offset) });
          break;
        }

        if (matchIndex > offset) {
          highlighted.push({
            type: "text",
            value: text.slice(offset, matchIndex),
          });
        }
        highlighted.push({
          type: "element",
          tagName: "mark",
          properties: { className: ["markdown-search-match"] },
          children: [
            { type: "text", value: text.slice(matchIndex, matchIndex + query.length) },
          ],
        });
        offset = matchIndex + query.length;
      }

      return highlighted;
    });
  };

  visit(tree);
};

function MarkdownCodeBlock({ children }) {
  const preRef = useRef(null);
  const timerRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const codeElement = isValidElement(children) ? children : null;
  const className =
    typeof codeElement?.props?.className === "string"
      ? codeElement.props.className
      : "";
  const language = className.match(/(?:^|\s)language-([\w-]+)/)?.[1] || "";

  useEffect(
    () => () => window.clearTimeout(timerRef.current),
    []
  );

  const handleCopy = async () => {
    const text = preRef.current?.textContent || "";
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="markdown-code-block">
      <div className="markdown-code-head">
        <span className="markdown-code-language">{language || "Code"}</span>
        <button
          type="button"
          className="markdown-code-copy"
          onClick={handleCopy}
          aria-label={copied ? "Code copied" : "Copy code"}
          title={copied ? "Copied" : "Copy code"}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre ref={preRef}>{children}</pre>
    </div>
  );
}

function MarkdownTable({ children }) {
  return (
    <div className="markdown-table-wrap">
      <table>{children}</table>
    </div>
  );
}

export default function MarkdownRenderer({
  content,
  className = "",
  searchQuery = "",
  onClick,
  breaks = true,
}) {
  const normalizedSearchQuery = String(searchQuery ?? "").trim();
  const remarkPlugins = breaks ? [remarkGfm, remarkBreaks] : [remarkGfm];
  const rehypePlugins = [
    [rehypeHighlight, { detect: false, ignoreMissing: true }],
    ...(normalizedSearchQuery
      ? [createSearchHighlightPlugin(normalizedSearchQuery)]
      : []),
  ];

  return (
    <div
      className={`markdown-content ${className}`.trim()}
      onClick={onClick}
    >
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={{
          pre: MarkdownCodeBlock,
          table: MarkdownTable,
          mark: ({ children }) => (
            <mark className="markdown-search-match">{children}</mark>
          ),
        }}
      >
        {String(content ?? "")}
      </ReactMarkdown>
    </div>
  );
}
